package in.co.conanstudy.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "ConanUpdater")
public class ConanUpdaterPlugin extends Plugin {

    private static final String EXPECTED_PACKAGE = "in.co.conanstudy.app";
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo pkg = getInstalledPackageInfo(pm, ctx.getPackageName());

            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? pkg.getLongVersionCode()
                : pkg.versionCode;
            String versionName = pkg.versionName != null ? pkg.versionName : "1.0.0";
            Set<String> certs = extractSigningCertSha256Set(pkg);
            String primaryCert = certs.isEmpty() ? "" : certs.iterator().next();

            JSObject ret = new JSObject();
            ret.put("packageName", ctx.getPackageName());
            ret.put("versionName", versionName);
            ret.put("versionCode", versionCode);
            ret.put("signingCertSha256", primaryCert);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Unable to read installed app version info.", e);
        }
    }

    @PluginMethod
    public void downloadAndInstallUpdate(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String rawFileName = call.getString("fileName", "");
        String expectedSha256 = call.getString("expectedSha256", "").trim().toLowerCase(Locale.ROOT);
        long expectedSizeBytes = call.getLong("expectedSizeBytes", 0L);
        String expectedSigningCert = call.getString("expectedSigningCertSha256", "").trim().toLowerCase(Locale.ROOT);

        if (rawUrl == null || !rawUrl.toLowerCase(Locale.ROOT).startsWith("https://")) {
            call.reject("Refused insecure update URL. HTTPS is required.");
            return;
        }
        if (rawFileName == null || !rawFileName.matches("^CONAN-AI-v\\d+\\.\\d+\\.\\d+(?:-[a-zA-Z0-9._-]+)?\\.apk$")) {
            call.reject("Invalid immutable APK filename.");
            return;
        }
        if (!expectedSha256.matches("^[a-f0-9]{64}$")) {
            call.reject("Missing or invalid SHA-256 checksum metadata.");
            return;
        }
        if (expectedSizeBytes <= 0L) {
            call.reject("Missing or invalid expected APK file size.");
            return;
        }

        executor.execute(() -> {
            File targetFile = null;
            HttpURLConnection conn = null;
            try {
                Context ctx = getContext();
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    call.reject("Could not prepare update cache directory.");
                    return;
                }
                targetFile = new File(updatesDir, rawFileName);
                String canonicalDir = updatesDir.getCanonicalPath() + File.separator;
                if (!targetFile.getCanonicalPath().startsWith(canonicalDir)) {
                    call.reject("Blocked unsafe update file path.");
                    return;
                }

                // Download over HTTPS only
                URL url = new URL(rawUrl);
                if (!"https".equalsIgnoreCase(url.getProtocol())) {
                    call.reject("HTTPS is strictly required for app updates.");
                    return;
                }
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setInstanceFollowRedirects(true);
                conn.connect();

                int code = conn.getResponseCode();
                if (code != HttpURLConnection.HTTP_OK) {
                    call.reject("Update download failed (HTTP " + code + "). Please retry.");
                    return;
                }

                String contentType = conn.getContentType();
                if (contentType != null && (contentType.toLowerCase(Locale.ROOT).contains("text/html")
                        || contentType.toLowerCase(Locale.ROOT).contains("application/json"))) {
                    call.reject("Update server did not return a valid Android APK binary.");
                    return;
                }

                long total = conn.getContentLengthLong() > 0 ? conn.getContentLengthLong() : expectedSizeBytes;
                long received = 0L;
                byte[] buffer = new byte[16 * 1024];

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(targetFile, false)) {
                    int n;
                    int lastReportedPct = -1;
                    while ((n = in.read(buffer)) != -1) {
                        out.write(buffer, 0, n);
                        received += n;
                        int pct = total > 0 ? (int) Math.min(92, (received * 92L) / total) : 50;
                        if (pct != lastReportedPct) {
                            lastReportedPct = pct;
                            emitProgress("downloading", received, total, pct, "Downloading CONAN AI update...");
                        }
                    }
                    out.flush();
                }

                emitProgress("verifying", received, expectedSizeBytes, 95, "Verifying file size & SHA-256 checksum...");

                if (targetFile.length() != expectedSizeBytes) {
                    safeDelete(targetFile);
                    call.reject("Downloaded APK size mismatch. Update discarded for safety.");
                    return;
                }

                String actualSha256 = computeSha256(targetFile);
                if (!expectedSha256.equalsIgnoreCase(actualSha256)) {
                    safeDelete(targetFile);
                    call.reject("SHA-256 checksum verification failed. Update discarded for safety.");
                    return;
                }

                emitProgress("verifying", received, expectedSizeBytes, 98, "Verifying Android publisher signature...");

                PackageManager pm = ctx.getPackageManager();
                PackageInfo installedPkg = getInstalledPackageInfo(pm, ctx.getPackageName());
                PackageInfo archivePkg = getArchivePackageInfo(pm, targetFile.getAbsolutePath());

                if (archivePkg == null || !EXPECTED_PACKAGE.equals(archivePkg.packageName)) {
                    safeDelete(targetFile);
                    call.reject("Update package ID mismatch. Blocked to protect your installed app.");
                    return;
                }

                long installedCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? installedPkg.getLongVersionCode()
                    : installedPkg.versionCode;
                long archiveCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? archivePkg.getLongVersionCode()
                    : archivePkg.versionCode;

                if (archiveCode <= installedCode) {
                    safeDelete(targetFile);
                    call.reject("Downloaded APK version is not newer than your installed version.");
                    return;
                }

                // Critical: ensure signing certificate matches currently installed app before invoking installer
                Set<String> installedCerts = extractSigningCertSha256Set(installedPkg);
                Set<String> archiveCerts = extractSigningCertSha256Set(archivePkg);
                if (installedCerts.isEmpty() || archiveCerts.isEmpty() || !setsOverlap(installedCerts, archiveCerts)) {
                    safeDelete(targetFile);
                    call.reject("Signing certificate mismatch detected! Update blocked so your existing app data stays safe.");
                    return;
                }
                if (expectedSigningCert.matches("^[a-f0-9]{64}$") && !archiveCerts.contains(expectedSigningCert)) {
                    safeDelete(targetFile);
                    call.reject("APK signing certificate does not match trusted release metadata.");
                    return;
                }

                // Android 8.0+ requires explicit user permission to launch package installer from this app
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !pm.canRequestPackageInstalls()) {
                    Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                    permIntent.setData(Uri.parse("package:" + ctx.getPackageName()));
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(permIntent);
                    call.reject("Please enable 'Allow from this source' for CONAN AI in Settings, then tap Download Update again.");
                    return;
                }

                emitProgress("installing", received, expectedSizeBytes, 100, "Opening Android system installer...");

                Uri contentUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    targetFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("status", "installer_launched");
                call.resolve(ret);
            } catch (Exception e) {
                safeDelete(targetFile);
                call.reject("Update failed: " + (e.getMessage() != null ? e.getMessage() : "Unknown error"));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    private void emitProgress(String phase, long received, long total, int percent, String message) {
        JSObject payload = new JSObject();
        payload.put("phase", phase);
        payload.put("receivedBytes", received);
        payload.put("totalBytes", total);
        payload.put("percent", percent);
        payload.put("message", message);
        notifyListeners("downloadProgress", payload);
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getInstalledPackageInfo(PackageManager pm, String packageName) throws PackageManager.NameNotFoundException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pm.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES);
        }
        return pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES);
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getArchivePackageInfo(PackageManager pm, String apkPath) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNING_CERTIFICATES);
        }
        return pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNATURES);
    }

    @SuppressWarnings("deprecation")
    private static Set<String> extractSigningCertSha256Set(PackageInfo pkg) {
        Set<String> result = new HashSet<>();
        if (pkg == null) return result;
        try {
            Signature[] sigs = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && pkg.signingInfo != null) {
                SigningInfo si = pkg.signingInfo;
                sigs = si.hasMultipleSigners() ? si.getApkContentsSigners() : si.getSigningCertificateHistory();
            } else if (pkg.signatures != null) {
                sigs = pkg.signatures;
            }
            if (sigs != null) {
                for (Signature sig : sigs) {
                    MessageDigest md = MessageDigest.getInstance("SHA-256");
                    byte[] digest = md.digest(sig.toByteArray());
                    result.add(bytesToHex(digest));
                }
            }
        } catch (Exception ignored) {
            // Leave empty set to fail closed
        }
        return result;
    }

    private static boolean setsOverlap(Set<String> a, Set<String> b) {
        for (String s : a) {
            if (b.contains(s)) return true;
        }
        return false;
    }

    private static String computeSha256(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[16 * 1024];
        try (FileInputStream fis = new FileInputStream(file)) {
            int n;
            while ((n = fis.read(buf)) != -1) {
                md.update(buf, 0, n);
            }
        }
        return bytesToHex(md.digest());
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static void safeDelete(File f) {
        if (f != null && f.exists()) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
    }
}
