package io.github.snippe187.tppeak

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HostsTest {
    @Test
    fun privateAddresses() {
        for (ok in listOf("192.168.1.1", "10.0.0.5", "172.16.0.1", "172.31.255.255", "169.254.1.1")) assertTrue(ok, Hosts.isPrivateIpv4(ok))
        for (bad in listOf("8.8.8.8", "172.32.0.1", "127.0.0.1", "192.168.001.5", "192.168.1.256", "1.2.3", "a.b.c.d", "", " 192.168.1.1")) {
            assertFalse(bad, Hosts.isPrivateIpv4(bad))
        }
        assertFalse(Hosts.isPrivateIpv4(null))
    }

    @Test
    fun allowedHosts() {
        for (ok in listOf("192.168.1.1", "tppeak", "tppeak.lan", "wohnzimmer.local", "Buero-2.LOCAL")) assertTrue(ok, Hosts.isAllowedHost(ok))
        for (bad in listOf("8.8.8.8", "example.org", "evil.example.com", "a.b.lan", "tppeak.lan.evil.com", "-x", "a b", "", "192.168.1.1/evil", "user@192.168.1.1", "192.168.1.1:80")) {
            assertFalse(bad, Hosts.isAllowedHost(bad))
        }
        assertFalse(Hosts.isAllowedHost(null))
    }

    @Test
    fun urlsOnlyFromCheckedHosts() {
        assertEquals("http://192.168.1.1/", Hosts.urlFor("192.168.1.1"))
        assertEquals("http://tppeak.lan/", Hosts.urlFor("TPPeak.lan"))
        assertNull(Hosts.urlFor("example.org"))
    }

    private fun info(vararg overrides: Pair<String, String>): String {
        val fields = mutableMapOf(
            "product" to "\"TPPeak\"", "device" to "\"xiaomi-r4a\"", "version" to "\"0.1.0\"", "configured" to "true", "mode" to "\"ap\"",
        )
        for ((k, v) in overrides) fields[k] = v
        return "{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":[0,{" + fields.entries.joinToString(",") { "\"${it.key}\":${it.value}" } + "}]}"
    }

    @Test
    fun infoAnswers() {
        val ok = Hosts.parseInfo(info())
        assertNotNull(ok)
        assertEquals(DeviceInfo("xiaomi-r4a", "0.1.0", "ap", true), ok)
        assertNull(Hosts.parseInfo(info("product" to "\"Anderes\"")))
        assertNull(Hosts.parseInfo(info("version" to "\"0 1\"")))
        assertNull(Hosts.parseInfo(info("mode" to "\"x\"")))
        assertNull(Hosts.parseInfo(info("device" to "\"Gross\"")))
        assertNull(Hosts.parseInfo("kein json"))
        assertNull(Hosts.parseInfo(null))
        assertNull(Hosts.parseInfo("{\"result\":[2]}"))
        assertNull(Hosts.parseInfo(info("device" to "\"" + "x".repeat(5000) + "\"")))
    }

    @Test
    fun repoLinks() {
        assertTrue(Hosts.isRepoLink("https://github.com/Snippe187/TPPeak"))
        assertTrue(Hosts.isRepoLink("https://github.com/Snippe187/TPPeak/releases/tag/v0.2.0"))
        for (bad in listOf("http://github.com/Snippe187/TPPeak", "https://github.com/Anderer/TPPeak", "https://github.com.evil.example/Snippe187/TPPeak", "javascript:alert(1)", "")) {
            assertFalse(bad, Hosts.isRepoLink(bad))
        }
        assertFalse(Hosts.isRepoLink(null))
    }
}
