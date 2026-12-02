package io.github.snippe187.tppeak

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NavTest {
    @Test
    fun allEighteenAreasAreKnownOnce() {
        assertEquals(18, Nav.all.size)
        assertEquals(Nav.all.size, Nav.all.toSet().size)
    }

    @Test
    fun routesFromUrls() {
        assertEquals("devices", Nav.routeOf("http://192.168.1.1/#/devices"))
        assertEquals("home", Nav.routeOf("http://demo.lan/#/home"))
        assertEquals("wireguard", Nav.routeOf("http://tppeak.lan/#/wireguard"))
        assertNull(Nav.routeOf("http://192.168.1.1/"))
        assertNull(Nav.routeOf("http://192.168.1.1/#/erfunden"))
        assertNull(Nav.routeOf("http://192.168.1.1/#/../x"))
        assertNull(Nav.routeOf(null))
    }

    @Test
    fun tabsOfRoutes() {
        assertEquals(0, Nav.tabOf("home"))
        assertEquals(0, Nav.tabOf(null))
        assertEquals(1, Nav.tabOf("devices"))
        assertEquals(2, Nav.tabOf("radios"))
        assertEquals(3, Nav.tabOf("speedtest"))
        assertEquals(4, Nav.tabOf("system"))
        assertEquals(4, Nav.tabOf("guest"))
    }

    @Test
    fun scriptsOnlyForKnownRoutes() {
        assertEquals("location.hash='#/qos'", Nav.script("qos"))
        assertNull(Nav.script("x'; alert(1); '"))
        assertNull(Nav.script(""))
        assertFalse(Nav.isRoute(null))
        assertTrue(Nav.isRoute("update"))
    }
}
