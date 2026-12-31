package com.alllink.home;

import android.app.Activity;
import android.content.Intent;
import com.alllink.home.scan.ScanLibraryActivity;
import com.alllink.home.scan.HomePlan;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import dev.liquidglass.components.GlassTabBar;
import dev.liquidglass.components.GlassTabItem;
import dev.liquidglass.core.GlassBackdropLayout;
import dev.liquidglass.core.GlassConfig;
import dev.liquidglass.core.GlassIconType;
import dev.liquidglass.core.GlassSurface;
import java.io.IOException;
import java.util.Arrays;
import kotlin.Unit;

public final class MainActivity extends Activity {
    private static final String PAGE = "http://alllink.invalid/AllLink.html";
    private static final int PICK_PLAN = 7;
    private final ExecutorService reader = Executors.newSingleThreadExecutor();
    private int planRequest;
    private WebView browser;
    private GlassTabBar tabs;
    private GlassBackdropLayout glass;
    private boolean syncing;
    private boolean showTabs;
    private boolean keyboardVisible;
    private long nextFrame;
    private final Runnable updateScrollBackdrop = () -> {
        if (tabs.isShown() && GlassConfig.INSTANCE.getDefaultSurface() != GlassSurface.LIQUID) {
            glass.markBackdropDirty();
            tabs.invalidate();
        }
    };
    private final AccessibilityManager.TouchExplorationStateChangeListener onExplore =
        enabled -> browser.evaluateJavascript("window.syncAllLinkChrome?.()", null);

    // Only the embedded local page drives navigation. The bridge exposes no
    // device operations, files, credentials or arbitrary command execution.
    public final class Navigation {
        @JavascriptInterface public void openScanLibrary() {
            runOnUiThread(() -> {
                if (hasWindowFocus() && !isFinishing() && !isDestroyed() && PAGE.equals(browser.getUrl()))
                    startActivityForResult(new Intent(MainActivity.this, ScanLibraryActivity.class), PICK_PLAN);
            });
        }

        @JavascriptInterface public boolean supportsTabs() {
            return !getSystemService(AccessibilityManager.class).isTouchExplorationEnabled()
                    && getResources().getConfiguration().fontScale <= 1.3f;
        }

        @JavascriptInterface public void wallpaper(String encoded) {
            if (encoded == null || encoded.length() > 820000) return;
            // The JavaScript interface runs off the UI thread. Decode only
            // the fixed-size local wallpaper strip and discard malformed input.
            try {
                byte[] bytes = Base64.decode(encoded, Base64.NO_WRAP);
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
                if (bounds.outWidth != 768 || bounds.outHeight != 192) return;
                Bitmap strip = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (strip != null) runOnUiThread(() -> {
                    if (!isDestroyed()) tabs.setLiquidWallpaper(strip);
                });
            } catch (IllegalArgumentException ignored) { }
        }

        @JavascriptInterface public void update(int index, boolean visible, boolean dark, boolean liquid) {
            runOnUiThread(() -> {
                if (isDestroyed() || index < 0 || index >= tabs.getItems().size()) return;
                syncing = true;
                try {
                    GlassSurface surface = liquid ? GlassSurface.LIQUID : GlassSurface.FROSTED;
                    GlassConfig.INSTANCE.setTheme(dark, surface);
                    tabs.setSelectedIndex(index);
                    showTabs = visible;
                    boolean home = index == 0;
                    int statusColor = home ? 0xff30251c : (dark ? 0xff191a19 : 0xfff6f5f1);
                    getWindow().setStatusBarColor(statusColor);
                    getWindow().setNavigationBarColor(dark ? 0xff191a19 : 0xfff6f5f1);
                    getWindow().getDecorView().setSystemUiVisibility(dark ? 0 :
                        (home ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                    refreshTabs();
                } finally {
                    syncing = false;
                }
            });
        }
    }

    // Focus can stay on the chat input after Back dismisses the keyboard.
    // Track the real keyboard so navigation always returns with the viewport.
    private void onViewportChanged() {
        WindowInsets insets = glass.getRootWindowInsets();
        if (insets == null) return;
        boolean visible = Build.VERSION.SDK_INT >= 30
            ? insets.isVisible(WindowInsets.Type.ime())
            : insets.getSystemWindowInsetBottom() > insets.getStableInsetBottom();
        if (keyboardVisible == visible) return;
        keyboardVisible = visible;
        refreshTabs();
    }

    private void refreshTabs() {
        long frame = ++nextFrame;
        if (!showTabs || keyboardVisible) {
            tabs.setVisibility(View.GONE);
            return;
        }
        // Only sample after WebView has committed the latest page, so the lens
        // never freezes a blank WebView or the previous scene underneath it.
        browser.postVisualStateCallback(frame, new WebView.VisualStateCallback() {
            @Override public void onComplete(long id) {
                if (id != nextFrame || isDestroyed()) return;
                glass.markBackdropDirty();
                tabs.setVisibility(View.VISIBLE);
                tabs.invalidate();
            }
        });
    }

    private void installNavigation() {
        glass = new GlassBackdropLayout(this);
        glass.setCaptureScale(0.25f);
        glass.addView(browser);
        tabs = new GlassTabBar(this);
        tabs.setItems(Arrays.asList(
            new GlassTabItem("我的家", GlassIconType.HOME),
            new GlassTabItem("场景", GlassIconType.LAYERS),
            new GlassTabItem("管家", GlassIconType.SPARKLE),
            new GlassTabItem("动态", GlassIconType.BELL),
            new GlassTabItem("设置", GlassIconType.SLIDERS)));
        tabs.setVisibility(View.GONE);
        tabs.setOnTabSelected(i -> {
            if (!syncing && showTabs)
                browser.evaluateJavascript("window.allLinkSelect?.(" + i + ")", null);
            return Unit.INSTANCE;
        });
        float density = getResources().getDisplayMetrics().density;
        int width = Math.min(getResources().getDisplayMetrics().widthPixels, Math.round(510 * density));
        glass.addView(tabs, new FrameLayout.LayoutParams(width,
            Math.round(96 * density), Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL));
        // The native bar sits directly above the WebView. Coalesce scrolls:
        // re-sample once the content under the bar has stopped moving.
        browser.setOnScrollChangeListener((v, x, y, oldX, oldY) -> {
            v.removeCallbacks(updateScrollBackdrop);
            v.postDelayed(updateScrollBackdrop, 90);
        });
        browser.addJavascriptInterface(new Navigation(), "AllLinkChrome");
        getSystemService(AccessibilityManager.class).addTouchExplorationStateChangeListener(onExplore);
        setContentView(glass);
        glass.getViewTreeObserver().addOnGlobalLayoutListener(this::onViewportChanged);
    }

    private void refreshPlan(boolean open) {
        int request = ++planRequest;
        reader.execute(() -> {
            String scan = HomePlan.selected(getApplicationContext());
            String payload = scan == null ? "null" : JSONObject.quote(scan);
            runOnUiThread(() -> {
                if (request == planRequest && !isDestroyed() && PAGE.equals(browser.getUrl())) {
                    browser.evaluateJavascript("window.allLinkHomePlan?.(" + payload + "," + open + ")", null);
                }
            });
        });
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK_PLAN) refreshPlan(result == RESULT_OK);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        browser = new WebView(this);
        browser.setBackgroundColor(0xfff6f5f1);
        WebSettings options = browser.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setSupportMultipleWindows(false);
        browser.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (PAGE.equals(url)) refreshPlan(false);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return request.isForMainFrame();
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!"alllink.invalid".equals(request.getUrl().getHost())) return null;
                if (PAGE.equals(request.getUrl().toString())) {
                    try {
                        return new WebResourceResponse("text/html", "utf-8", getAssets().open("AllLink.html"));
                    } catch (IOException ignored) { }
                }
                return new WebResourceResponse("text/plain", "utf-8", null);
            }
        });
        installNavigation();
        browser.loadUrl(PAGE);
    }

    @Override public void onBackPressed() {
        browser.evaluateJavascript("window.allLinkBack && window.allLinkBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override public void onDestroy() {
        getSystemService(AccessibilityManager.class).removeTouchExplorationStateChangeListener(onExplore);
        ++planRequest;
        reader.shutdownNow();
        ++nextFrame;
        browser.removeCallbacks(updateScrollBackdrop);
        glass.removeAllViews();
        browser.destroy();
        super.onDestroy();
    }
}
