package io.github.snippe187.tppeak

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Handler
import android.os.Looper
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.URL
import java.util.concurrent.Executors

/** Ein gefundenes und nachgeprüftes Gerät. */
data class Found(val name: String, val host: String, val info: DeviceInfo)

/**
 * Sucht TPPeak-Geräte per mDNS (Dienst _tppeak._tcp) und fragt jedes Gerät bei "tppeak.info" nach, bevor es erscheint.
 * Die Angaben in der Liste stammen aus dieser Antwort, nicht aus dem mDNS-Eintrag.
 */
class Discovery(context: Context, private val onFound: (Found) -> Unit) {
    private val manager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val main = Handler(Looper.getMainLooper())
    private val pool = Executors.newSingleThreadExecutor()
    private val seen = HashSet<String>()
    private var listener: NsdManager.DiscoveryListener? = null

    fun start() {
        stop()
        seen.clear()
        val l = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) {}
            override fun onDiscoveryStopped(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onServiceLost(serviceInfo: NsdServiceInfo) {}
            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                @Suppress("DEPRECATION")
                manager.resolveService(serviceInfo, object : NsdManager.ResolveListener {
                    override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
                    override fun onServiceResolved(resolved: NsdServiceInfo) {
                        @Suppress("DEPRECATION")
                        val address = resolved.host as? Inet4Address ?: return
                        val ip = address.hostAddress ?: return
                        if (!Hosts.isPrivateIpv4(ip)) return
                        verify(resolved.serviceName ?: "?", ip)
                    }
                })
            }
        }
        listener = l
        manager.discoverServices("_tppeak._tcp", NsdManager.PROTOCOL_DNS_SD, l)
    }

    fun stop() {
        listener?.let { runCatching { manager.stopServiceDiscovery(it) } }
        listener = null
    }

    private fun verify(name: String, ip: String) {
        synchronized(seen) { if (!seen.add(ip)) return }
        pool.execute {
            val info = fetchInfo(ip) ?: return@execute
            main.post { onFound(Found(name.take(63), ip, info)) }
        }
    }

    companion object {
        private const val BODY =
            "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"call\",\"params\":[\"00000000000000000000000000000000\",\"tppeak\",\"info\",{}]}"

        /** Fragt "tppeak.info" ab (feste Anfrage, kurze Zeitgrenze, Antwort höchstens 4 KiB). Nur für geprüfte Adressen aufrufen. */
        fun fetchInfo(host: String): DeviceInfo? {
            val url = Hosts.urlFor(host) ?: return null
            return try {
                val c = URL(url + "ubus").openConnection() as HttpURLConnection
                c.connectTimeout = 3000
                c.readTimeout = 3000
                c.requestMethod = "POST"
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.instanceFollowRedirects = false
                c.outputStream.use { it.write(BODY.toByteArray()) }
                if (c.responseCode != 200) return null
                val buffer = ByteArray(4097)
                var length = 0
                c.inputStream.use { stream ->
                    while (length < buffer.size) {
                        val read = stream.read(buffer, length, buffer.size - length)
                        if (read < 0) break
                        length += read
                    }
                }
                val text = String(buffer, 0, length, Charsets.UTF_8)
                Hosts.parseInfo(text)
            } catch (e: Exception) {
                null
            }
        }
    }
}
