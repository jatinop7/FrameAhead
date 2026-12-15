package app.frameahead.demo;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Supplies a secure local origin for WebGL, storage and workers without a server. */
final class LocalContent extends WebViewClient {
    private static final String HOST = "frameahead.invalid";
    static final String INDEX = "https://" + HOST + "/index.html";
    private static final String POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
            + "style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; "
            + "img-src 'self' data: blob:; media-src 'self' data: blob:; "
            + "font-src 'self' data:; connect-src 'self' blob:; "
            + "object-src 'none'; frame-src 'none'; frame-ancestors 'none'; "
            + "base-uri 'none'; form-action 'none'";
    private final AssetManager assets;

    LocalContent(AssetManager assets) {
        this.assets = assets;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        // No links, popups or nested documents should inherit the native bridge.
        return !request.isForMainFrame()
                || !INDEX.equals(request.getUrl().buildUpon().fragment(null).build().toString());
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        String path = uri.getPath();
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getEncodedAuthority())
                || !"GET".equals(request.getMethod()) || path == null || !path.startsWith("/")
                || (request.isForMainFrame() && !"/index.html".equals(path))) {
            return missing();
        }
        String name = path.substring(1);
        for (String segment : name.split("/", -1)) {
            if (segment.isEmpty() || segment.startsWith(".") || segment.indexOf('\\') >= 0
                    || segment.indexOf(0) >= 0) return missing();
        }
        try {
            InputStream stream = assets.open(name, AssetManager.ACCESS_STREAMING);
            Map<String, String> headers = new HashMap<>();
            headers.put("Content-Security-Policy", POLICY);
            headers.put("X-Content-Type-Options", "nosniff");
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse(mimeType(name), null, 200, "OK", headers, stream);
        } catch (IOException ignored) {
            return missing();
        }
    }

    private static String mimeType(String name) {
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "mjs":
            case "js": return "application/javascript";
            case "json": return "application/json";
            case "wasm": return "application/wasm";
            case "svg": return "image/svg+xml";
            case "woff2": return "font/woff2";
            default:
                String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return type != null ? type : "application/octet-stream";
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                null, new ByteArrayInputStream(new byte[0]));
    }
}
