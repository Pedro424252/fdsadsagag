package gaks;

import com.google.gson.*;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.*;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.rendering.v1.LivingEntityFeatureRendererRegistrationCallback;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.model.ModelPart;
import net.minecraft.client.render.OverlayTexture;
import net.minecraft.client.render.RenderLayers;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.command.OrderedRenderCommandQueue;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.feature.FeatureRenderer;
import net.minecraft.client.render.entity.feature.FeatureRendererContext;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.RotationAxis;

public class Cosmetics implements ClientModInitializer {
    static final Identifier WHITE = Identifier.of("gaksmc", "white.png");
    static final List<float[]> HAT = new ArrayList<>(), WINGS = new ArrayList<>();

    @Override
    public void onInitializeClient() {
        load();
        LivingEntityFeatureRendererRegistrationCallback.EVENT.register((type, renderer, helper, context) -> {
            if (renderer instanceof PlayerEntityRenderer<?>) helper.register(new Layer(cast(renderer)));
        });
    }

    @SuppressWarnings("unchecked")
    static FeatureRendererContext<PlayerEntityRenderState, PlayerEntityModel> cast(Object o) {
        return (FeatureRendererContext<PlayerEntityRenderState, PlayerEntityModel>) o;
    }

    // Launcher'ın yazdığı seçimi okur: {"hat":"crown","wings":"angel"}
    static void load() {
        try (var in = Cosmetics.class.getResourceAsStream("/assets/gaksmc/cosmetics3d.json")) {
            var file = FabricLoader.getInstance().getConfigDir().resolve("gaksmc-cosmetics.json");
            var sel = JsonParser.parseString(Files.readString(file)).getAsJsonObject();
            var all = JsonParser.parseReader(new InputStreamReader(in, StandardCharsets.UTF_8)).getAsJsonArray();
            for (var e : all) {
                var c = e.getAsJsonObject();
                String slot = c.get("slot").getAsString();
                if (!sel.has(slot) || !sel.get(slot).getAsString().equals(c.get("id").getAsString())) continue;
                for (var b : c.getAsJsonArray("boxes")) {
                    var a = b.getAsJsonArray();
                    float[] f = new float[7];
                    for (int i = 0; i < 6; i++) f[i] = a.get(i).getAsFloat() / 16f;
                    f[6] = Float.intBitsToFloat(0xFF000000 | Integer.parseInt(a.get(6).getAsString(), 16));
                    (slot.equals("hat") ? HAT : WINGS).add(f);
                }
            }
        } catch (Exception e) {
            System.out.println("[GaksMC] kozmetik okunamadı: " + e);
        }
    }

    static class Layer extends FeatureRenderer<PlayerEntityRenderState, PlayerEntityModel> {
        Layer(FeatureRendererContext<PlayerEntityRenderState, PlayerEntityModel> ctx) { super(ctx); }

        @Override
        public void render(MatrixStack m, OrderedRenderCommandQueue queue, int light, PlayerEntityRenderState s, float a, float b) {
            var me = MinecraftClient.getInstance().player;
            if (me == null || s.id != me.getId() || s.invisible) return;
            if (!HAT.isEmpty()) attach(m, queue, light, getContextModel().head, HAT);
            if (WINGS.isEmpty()) return;
            float flap = 30f + (float) Math.sin(s.age * 0.12f) * 14f;
            for (int side : new int[]{1, -1}) {
                m.push();
                getContextModel().body.applyTransform(m);
                m.translate(side / 16f, 3 / 16f, 2.3f / 16f);
                m.scale(side, 1, 1);
                m.multiply(RotationAxis.POSITIVE_Y.rotationDegrees(-flap));
                draw(m, queue, light, WINGS);
                m.pop();
            }
        }

        static void attach(MatrixStack m, OrderedRenderCommandQueue q, int light, ModelPart part, List<float[]> boxes) {
            m.push();
            part.applyTransform(m);
            draw(m, q, light, boxes);
            m.pop();
        }

        static void draw(MatrixStack m, OrderedRenderCommandQueue q, int light, List<float[]> boxes) {
            q.submitCustom(m, RenderLayers.entityCutoutNoCull(WHITE), (entry, v) -> {
                for (float[] c : boxes) box(entry, v, light, c);
            });
        }

        static void box(MatrixStack.Entry e, VertexConsumer v, int light, float[] c) {
            float x = c[0], y = c[1], z = c[2], X = x + c[3], Y = y + c[4], Z = z + c[5];
            int col = Float.floatToRawIntBits(c[6]);
            quad(e, v, light, col, 0, 0, -1, x,y,z, X,y,z, X,Y,z, x,Y,z);
            quad(e, v, light, col, 0, 0, 1, X,y,Z, x,y,Z, x,Y,Z, X,Y,Z);
            quad(e, v, light, col, -1, 0, 0, x,y,Z, x,y,z, x,Y,z, x,Y,Z);
            quad(e, v, light, col, 1, 0, 0, X,y,z, X,y,Z, X,Y,Z, X,Y,z);
            quad(e, v, light, col, 0, -1, 0, x,y,Z, X,y,Z, X,y,z, x,y,z);
            quad(e, v, light, col, 0, 1, 0, x,Y,z, X,Y,z, X,Y,Z, x,Y,Z);
        }

        static void quad(MatrixStack.Entry e, VertexConsumer v, int light, int col, float nx, float ny, float nz, float... p) {
            for (int i = 0; i < 12; i += 3)
                v.vertex(e, p[i], p[i + 1], p[i + 2]).color(col).texture(0, 0).overlay(OverlayTexture.DEFAULT_UV).light(light).normal(e, nx, ny, nz);
        }
    }
}
