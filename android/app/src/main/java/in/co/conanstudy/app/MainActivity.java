package in.co.conanstudy.app;

import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import io.capawesome.capacitorjs.plugins.firebase.authentication.FirebaseAuthenticationPlugin;

public class MainActivity extends BridgeActivity {

    private static final int CONAN_DARK_BG = Color.parseColor("#06070b");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ConanUpdaterPlugin.class);
        registerPlugin(FirebaseAuthenticationPlugin.class);
        super.onCreate(savedInstanceState);

        configureNativeWindowAndInsets();

        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }

        WebView webView = this.bridge.getWebView();
        webView.setBackgroundColor(CONAN_DARK_BG);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setJavaScriptEnabled(true);

        // Handle safe external UPI (Google Pay, PhonePe), contact intents, and main-frame error recovery
        this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (handleExternalScheme(uri)) {
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, request);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    view.loadUrl("file:///android_asset/public/offline.html");
                }
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != null) {
                    view.post(view::reload);
                }
                return true;
            }
        });

        // Allow students to download generated explanation videos and PDFs to Downloads/
        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url == null || url.startsWith("blob:") || url.startsWith("data:")) {
                Toast.makeText(
                    MainActivity.this,
                    "Use the in-app Save button to export this file.",
                    Toast.LENGTH_SHORT
                ).show();
                return;
            }
            try {
                Uri uri = Uri.parse(url);
                if (!"https".equalsIgnoreCase(uri.getScheme())) {
                    return;
                }
                DownloadManager.Request request = new DownloadManager.Request(uri);
                String cookies = CookieManager.getInstance().getCookie(url);
                if (cookies != null) {
                    request.addRequestHeader("cookie", cookies);
                }
                request.addRequestHeader("User-Agent", userAgent);
                request.setMimeType(mimetype);
                String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                request.setTitle(fileName);
                request.setDescription("Downloading from CONAN AI");
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);

                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    dm.enqueue(request);
                    Toast.makeText(
                        MainActivity.this,
                        "Downloading " + fileName + "...",
                        Toast.LENGTH_SHORT
                    ).show();
                }
            } catch (Exception e) {
                Toast.makeText(
                    MainActivity.this,
                    "Could not start download. Please try again.",
                    Toast.LENGTH_SHORT
                ).show();
            }
        });
    }

    /**
     * Ensures CONAN AI renders edge-to-edge on dark obsidian surfaces and resizes
     * the WebView cleanly above the soft keyboard across Android versions (including
     * Android 15/16 API 35-36 where edge-to-edge is enforced by default).
     */
    private void configureNativeWindowAndInsets() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        window.getDecorView().setBackgroundColor(CONAN_DARK_BG);
        WindowCompat.setDecorFitsSystemWindows(window, false);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);

        View contentView = findViewById(android.R.id.content);
        if (contentView == null) {
            return;
        }
        contentView.setBackgroundColor(CONAN_DARK_BG);
        ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
            Insets systemBars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            int bottomInset = Math.max(systemBars.bottom, ime.bottom);
            if (view.getPaddingLeft() != systemBars.left
                    || view.getPaddingTop() != systemBars.top
                    || view.getPaddingRight() != systemBars.right
                    || view.getPaddingBottom() != bottomInset) {
                view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottomInset);
            }
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(contentView);
    }

    private boolean handleExternalScheme(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();

        // Launch GPay, PhonePe, generic UPI, WhatsApp support, email, and phone safely outside WebView
        boolean isWhatsAppHttps = "https".equals(scheme) && ("wa.me".equals(host) || "api.whatsapp.com".equals(host));
        if ("upi".equals(scheme) || "tez".equals(scheme) || "phonepe".equals(scheme)
                || "whatsapp".equals(scheme) || isWhatsAppHttps
                || "mailto".equals(scheme) || "tel".equals(scheme)) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (ActivityNotFoundException e) {
                Toast.makeText(
                    this,
                    "No compatible app found on this device. Please use the QR payment option.",
                    Toast.LENGTH_LONG
                ).show();
            }
            return true;
        }

        if ("intent".equals(scheme)) {
            try {
                Intent intent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME);
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                intent.setComponent(null);
                intent.setSelector(null);
                if (intent.resolveActivity(getPackageManager()) != null) {
                    startActivity(intent);
                    return true;
                }
                String fallbackUrl = intent.getStringExtra("browser_fallback_url");
                if (fallbackUrl != null && fallbackUrl.startsWith("https://")) {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl)));
                    return true;
                }
            } catch (Exception ignored) {
                Toast.makeText(
                    this,
                    "Could not open external payment app. Try scanning the official QR code.",
                    Toast.LENGTH_LONG
                ).show();
            }
            return true;
        }

        return false;
    }
}
