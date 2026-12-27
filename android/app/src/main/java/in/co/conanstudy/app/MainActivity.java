package in.co.conanstudy.app;

import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.widget.Toast;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ConanUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }

        WebView webView = this.bridge.getWebView();

        // Handle safe external UPI (Google Pay, PhonePe) and contact intents without breaking WebView
        this.bridge.setWebViewClient(new BridgeWebViewClient(this.bridge) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (handleExternalScheme(uri)) {
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, request);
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

    private boolean handleExternalScheme(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();

        // Launch GPay, PhonePe, generic UPI, WhatsApp support, email, and phone safely outside WebView
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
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
