package io.github.snippe187.tppeak

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import java.io.ByteArrayInputStream

/**
 * Zeigt die Weboberfläche eines Geräts. Geladen wird nur vom gewählten Gerät selbst: Alles andere (fremde Hosts, andere Schemata)
 * wird blockiert; Links auf das TPPeak-Repo öffnen im Browser.
 */
class WebActivity : Activity() {
    private lateinit var web: WebView
    private var host: String = ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        host = (intent.getStringExtra(EXTRA_HOST) ?: "").lowercase()
        val url = Hosts.urlFor(host)
        if (url == null) {
            Toast.makeText(this, R.string.bad_address, Toast.LENGTH_LONG).show()
            finish()
            return
        }

        web = WebView(this)
        web.setBackgroundColor(0xFF000000.toInt())
        with(web.settings) {
            javaScriptEnabled = true // die Oberfläche ist eine JavaScript-Anwendung
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            @Suppress("DEPRECATION")
            savePassword = false
            @Suppress("DEPRECATION")
            saveFormData = false
        }
        WebView.setWebContentsDebuggingEnabled(false)

        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val target = request.url
                if (target.host?.lowercase() == host && target.scheme == "http") return false
                if (Hosts.isRepoLink(target.toString())) {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target.toString())))
                } else {
                    Toast.makeText(this@WebActivity, R.string.blocked, Toast.LENGTH_SHORT).show()
                }
                return true
            }

            // Auch Unteranfragen nur an das Gerät selbst
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val target = request.url
                if (target.host?.lowercase() == host && target.scheme == "http") return null
                return WebResourceResponse("text/plain", "utf-8", 403, "Blocked", emptyMap(), ByteArrayInputStream(ByteArray(0)))
            }
        }
        setContentView(web)
        web.loadUrl(url)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::web.isInitialized && web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_HOST = "host"
    }
}
