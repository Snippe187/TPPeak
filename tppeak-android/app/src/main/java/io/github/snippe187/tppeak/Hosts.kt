package io.github.snippe187.tppeak

import org.json.JSONObject

/** Angaben zu einem Gerät, wie es "tppeak.info" meldet (ohne Anmeldung abrufbar). */
data class DeviceInfo(val device: String, val version: String, val mode: String, val configured: Boolean)

/**
 * Prüfungen für Adressen und Antworten. Alles, was aus dem Netz kommt (mDNS-Einträge, Antworten, Links), gilt als fremde Eingabe:
 * Die App lädt nur Seiten aus dem Heimnetz und baut Adressen nur aus geprüften Teilen.
 */
object Hosts {
    private val ipv4 = Regex("^(0|[1-9][0-9]{0,2})[.](0|[1-9][0-9]{0,2})[.](0|[1-9][0-9]{0,2})[.](0|[1-9][0-9]{0,2})$")
    private val label = Regex("^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")
    private val deviceId = Regex("^[a-z0-9-]{1,32}$")
    private val versionText = Regex("^[0-9A-Za-z._+~-]{1,32}$")

    /** Private IPv4-Adresse: 10/8, 172.16/12, 192.168/16 oder 169.254/16. */
    fun isPrivateIpv4(s: String?): Boolean {
        val m = ipv4.matchEntire(s ?: return false) ?: return false
        val o = m.groupValues.drop(1).map { it.toInt() }
        if (o.any { it > 255 }) return false
        return o[0] == 10 || (o[0] == 172 && o[1] in 16..31) || (o[0] == 192 && o[1] == 168) || (o[0] == 169 && o[1] == 254)
    }

    /** Erlaubt: private IPv4-Adresse oder ein Name im Heimnetz (einzelnes Wort oder Endung .lan/.local). */
    fun isAllowedHost(host: String?): Boolean {
        val h = (host ?: return false).lowercase()
        if (h.isEmpty() || h.length > 253) return false
        if (isPrivateIpv4(h)) return true
        if (ipv4.matches(h)) return false // öffentliche Adresse
        val parts = h.split(".")
        val local = parts.size == 1 || (parts.size == 2 && parts[1] in setOf("lan", "local"))
        return local && parts.all { label.matches(it) }
    }

    /** Adresse der Oberfläche eines Geräts, nur aus einem geprüften Namen oder einer geprüften IP. */
    fun urlFor(host: String): String? = if (isAllowedHost(host)) "http://${host.lowercase()}/" else null

    /** Antwort von "tppeak.info" (JSON-RPC) streng prüfen; null bei allem, was nicht genau passt. */
    fun parseInfo(body: String?): DeviceInfo? {
        if (body == null || body.length > 4096) return null
        return try {
            val result = JSONObject(body).getJSONArray("result")
            if (result.getInt(0) != 0) return null
            val info = result.getJSONObject(1)
            val device = info.getString("device")
            val version = info.getString("version")
            val mode = info.getString("mode")
            if (info.getString("product") != "TPPeak" || !deviceId.matches(device) || !versionText.matches(version) ||
                mode !in setOf("router", "ap") || !info.has("configured")
            ) null else DeviceInfo(device, version, mode, info.getBoolean("configured"))
        } catch (e: Exception) {
            null
        }
    }

    /** Darf ein Link aus der Oberfläche im Browser geöffnet werden? Nur das TPPeak-Repo auf GitHub. */
    fun isRepoLink(url: String?): Boolean =
        url != null && Regex("^https://github[.]com/Snippe187/TPPeak(/[A-Za-z0-9._~%/+=?&#-]{0,200})?$").matches(url)
}
