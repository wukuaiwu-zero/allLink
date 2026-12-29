package com.alllink.home;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.IOException;

public final class MainActivity extends Activity {
    private static final String PAGE = "http://alllink.invalid/AllLink.html";
    private WebView browser;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        browser = new WebView(this);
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
        setContentView(browser);
        browser.loadUrl(PAGE);
    }

    @Override public void onBackPressed() {
        browser.evaluateJavascript("window.allLinkBack && window.allLinkBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override public void onDestroy() {
        browser.destroy();
        super.onDestroy();
    }
}
