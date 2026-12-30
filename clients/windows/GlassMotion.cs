using LiquidGlass.WinUI.Core;
using System.Text.Json;

namespace AllLink;

// Compute the motion once with the Windows library. WebView2 interpolates the
// samples at the display refresh rate, without any per-frame interop calls.
internal static class GlassMotion
{
    private static float[] Sample(SpringParams profile)
    {
        var state = new SpringState();
        var samples = new List<float> { 0f };
        for (var i = 0; i < 75; i++) {
            bool moving = state.Step(1f, profile, 1f / 60f);
            samples.Add(state.X);
            if (!moving) break;
        }
        samples[^1] = 1f;
        return samples.ToArray();
    }

    public static string Bootstrap()
    {
        var curves = new {
            slide = Sample(GlassSprings.Slide),
            press = Sample(GlassSprings.Press),
            open = Sample(GlassSprings.DialogOpen),
            stretch = Sample(GlassSprings.TabStretch)
        };
        return "window.allLinkMotion = " + JsonSerializer.Serialize(curves) + ";";
    }
}
