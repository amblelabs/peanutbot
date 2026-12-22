import { type Cmd, type Ctx } from "~/util/base.ts";
import { Routes, type Client, type Interaction } from "discord.js";

const IS_COMPONENTS_V2 = 1 << 15; // 32768
const EPHEMERAL = 1 << 6; // 64
const INTERACTION_RESPONSE_MESSAGE = 4;
const INTERACTION_RESPONSE_MODAL = 9;

const hookedClients = new WeakSet<Client>();

function ensureRawHook(client: Client) {
    if (hookedClients.has(client)) return;
    hookedClients.add(client);

    client.on("raw", async (packet: any) => {
        if (packet.t !== "INTERACTION_CREATE") return;
        const d = packet.d;

        // 2. Button click (interaction type 3) -> bypass discord.js and send Modal callback directly
        if (d?.type === 3 && d?.data?.custom_id === "open_type28_modal") {
            console.log("[testcomponents] Button clicked:", d.id);
            try {
                await client.rest.post(Routes.interactionCallback(d.id, d.token), {
                    auth: false,
                    body: {
                        type: INTERACTION_RESPONSE_MODAL,
                        data: {
                            custom_id: "type28_modal",
                            title: "Type 28 Test",
                            components: [
                                {
                                    type: 18,
                                    label: "Type 28 Input",
                                    description: "Testing type 28 component",
                                    component: {
                                        type: 28,
                                        custom_id: "custom_id",
                                        required: true,
                                        default: 6758711
                                    }
                                }
                            ]
                        }
                    }
                });
                console.log("[testcomponents] Modal callback accepted (HTTP 204)");
            } catch (err: any) {
                const details = JSON.stringify(err?.rawError ?? err?.message ?? String(err), null, 2);
                console.error("[testcomponents] Modal callback failed:", details);

                await client.rest
                    .post(Routes.interactionCallback(d.id, d.token), {
                        auth: false,
                        body: {
                            type: INTERACTION_RESPONSE_MESSAGE,
                            data: {
                                content: `Modal failed:\n\`\`\`json\n${details.slice(0, 1900)}\n\`\`\``,
                                flags: EPHEMERAL
                            }
                        }
                    })
                    .catch((e) => console.error("[testcomponents] Error reply failed:", e));
            }
            return;
        }

        // 3. Modal submit (interaction type 5) -> reply with raw submitted data directly
        if (d?.type === 5 && d?.data?.custom_id === "type28_modal") {
            console.log("[testcomponents] Modal submitted:", JSON.stringify(d.data, null, 2));

            const colorComponent = d.data?.components?.find(
                (c: any) => c.type === 18 && c.component?.type === 28
            )?.component;

            const colorInt = colorComponent?.value ?? null;
            const colorHex =
                typeof colorInt === "number"
                    ? `#${colorInt.toString(16).padStart(6, "0").toUpperCase()}`
                    : null;

            const payload = JSON.stringify(
                { colorInt, colorHex, rawComponents: d.data?.components ?? null },
                null,
                2
            );

            await client.rest
                .post(Routes.interactionCallback(d.id, d.token), {
                    auth: false,
                    body: {
                        type: INTERACTION_RESPONSE_MESSAGE,
                        data: {
                            content: `Received parameters:\n\`\`\`json\n${payload.slice(0, 1900)}\n\`\`\``,
                            flags: EPHEMERAL
                        }
                    }
                })
                .catch((e) => console.error("[testcomponents] Modal reply failed:", e));
        }
    });
}

export default {
    data: { name: "testcomponents" },

    slash: (builder) =>
        builder
            .setName("testcomponents")
            .setDescription("Send a test message with type 24 and type 28 components"),

    onInteraction: async (ctx: Ctx, interaction: Interaction) => {
        ensureRawHook(interaction.client);

        // 1. Slash command -> send type 24 collapsible with a button inside an Action Row (type 1)
        if (interaction.isChatInputCommand() && interaction.commandName === "testcomponents") {
            await interaction.reply({
                flags: IS_COMPONENTS_V2,
                components: [
                    {
                        type: 24,
                        items: [
                            {
                                label: "colapsible test",
                                description: "testing closed thing",
                                expanded: false,
                                components: [
                                    {
                                        type: 10,
                                        content: "Click the button below to test component type 28."
                                    },
                                    {
                                        type: 1,
                                        components: [
                                            {
                                                type: 2,
                                                style: 1,
                                                label: "Open Type 28 Modal",
                                                custom_id: "open_type28_modal"
                                            }
                                        ]
                                    },
                                    {
                                        type: 10,
                                        content: "Click text"
                                    }
                                ]
                            }
                        ]
                    }
                ] as any
            });
        }
    }
} as Cmd;