package com.alllink.home;

import android.app.Activity;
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
import java.io.IOException;
import java.util.Arrays;
import kotlin.Unit;

public final class MainActivity extends Activity {
    private static final String PAGE = "http://alllink.invalid/AllLink.html";
    private WebView browser;
    private GlassTabBar tabs;
    private GlassBackdropLayout glass;
    private boolean syncing;
    private boolean showTabs;
    private boolean keyboardVisible;
    private long nextFrame;
    private final Runnable updateScrollBackdrop = () -> {
        if (tabs.isShown()) {
            glass.markBackdropDirty();
            tabs.invalidate();
        }
    };
    private final AccessibilityManager.TouchExplorationStateChangeListener onExplore =
        enabled -> browser.evaluateJavascript("window.syncAllLinkChrome?.()", null);

    // Only the embedded local page drives navigation. The bridge exposes no
    // device operations, files, credentials or arbitrary command execution.
    public final class Navigation {
        @JavascriptInterface public boolean supportsTabs() {
            return !getSystemService(AccessibilityManager.class).isTouchExplorationEnabled()
                    && getResources().getConfiguration().fontScale <= 1.3f;
        }

        @JavascriptInterface public void update(int index, boolean visible, boolean dark) {
            runOnUiThread(() -> {
                if (isDestroyed() || index < 0 || index >= tabs.getItems().size()) return;
                syncing = true;
                try {
                    GlassConfig.INSTANCE.setTheme(dark, GlassConfig.INSTANCE.getDefaultSurface());
                    tabs.setSelectedIndex(index);
                    showTabs = visible;
                    int surface = dark ? 0xff121f37 : 0xffdbeaff;
                    getWindow().setStatusBarColor(surface);
                    getWindow().setNavigationBarColor(dark ? 0xff132639 : 0xffe6f5fa);
                    getWindow().getDecorView().setSystemUiVisibility(dark ? 0 :
                        View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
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

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        browser = new WebView(this);
        browser.setBackgroundColor(0xffdbeaff);
        WebSettings options = browser.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setSupportMultipleWindows(false);
        browser.setWebViewClient(new WebViewClient() {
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
        ++nextFrame;
        browser.removeCallbacks(updateScrollBackdrop);
        glass.removeAllViews();
        browser.destroy();
        super.onDestroy();
    }
}
