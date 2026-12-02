package io.github.snippe187.tppeak

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DemoTest {
    @Test
    fun demoHostIsAHomeNetworkName() {
        assertTrue(Hosts.isAllowedHost(Demo.HOST))
    }

    @Test
    fun assetPaths() {
        assertEquals("www/index.html", Demo.assetPath("/"))
        assertEquals("demo/demo-boot.js", Demo.assetPath("/demo-boot.js"))
        assertEquals("www/js/app.js", Demo.assetPath("/js/app.js"))
        assertEquals("www/css/theme.css", Demo.assetPath("/css/theme.css"))
        assertEquals("www/js/demo/mock-api.mjs", Demo.assetPath("/js/demo/mock-api.mjs"))
        assertEquals("www/img/logo.svg", Demo.assetPath("/img/logo.svg"))
    }

    @Test
    fun unsafePathsAreRejected() {
        for (bad in listOf("/../secret.js", "/js/../../x.js", "//evil.js", "/js/a b.js", "/js/%2e%2e/x.js", "/js/a.js?x=1", "/x.exe", "/noextension", "", "/" + "a".repeat(300) + ".js")) {
            assertNull(bad, Demo.assetPath(bad))
        }
        assertNull(Demo.assetPath(null))
    }

    @Test
    fun mimeTypes() {
        assertEquals("text/javascript", Demo.type("a.mjs"))
        assertEquals("text/html", Demo.type("index.html"))
        assertEquals("image/png", Demo.type("x.PNG"))
        assertNull(Demo.type("x.bin"))
    }

    @Test
    fun indexStartsThroughTheDemoBoot() {
        val html = "<body><script type=\"module\" src=\"js/app.js\"></script></body>"
        val patched = Demo.patchIndex(html)
        assertTrue(patched.contains("src=\"demo-boot.js\""))
        assertFalse(patched.contains("src=\"js/app.js\""))
    }
}
