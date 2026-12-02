package io.github.snippe187.tppeak

/**
 * Bereiche der Weboberfläche für die Navigationsleiste der App. Die Kennungen sind die Namen der Module in der Weboberfläche
 * (`#/home`, `#/devices` …). Zum Umschalten werden nur Kennungen aus dieser festen Liste verwendet, nie freie Eingaben.
 */
object Nav {
    /** Direkt in der unteren Leiste. */
    val main = listOf("home", "devices", "radios", "speedtest")

    /** Unter „Mehr“, gruppiert wie in der Weboberfläche: Gruppenname (Kennung) und Bereiche. */
    val more = listOf(
        "network" to listOf("guest", "leases", "netmap", "mesh", "qos"),
        "protect" to listOf("security", "adblock", "parental", "wireguard"),
        "tools" to listOf("schedules", "backup"),
        "tppeak" to listOf("peers", "update", "system"),
    )

    val all: List<String> = main + more.flatMap { it.second }

    private val fragment = Regex("#/([a-z]{2,12})")

    fun isRoute(id: String?): Boolean = id != null && id in all

    /** Bereich aus einer Adresse der Weboberfläche (`http://…/#/devices`), null bei allem Unbekannten. */
    fun routeOf(url: String?): String? {
        val id = fragment.find(url ?: return null)?.groupValues?.get(1)
        return if (isRoute(id)) id else null
    }

    /** Welcher Punkt der unteren Leiste ist für diesen Bereich gewählt? 0 bis 3 = Hauptbereiche, 4 = „Mehr“. Ohne Angabe: Übersicht. */
    fun tabOf(route: String?): Int {
        val index = main.indexOf(route ?: "home")
        return if (index >= 0) index else main.size
    }

    /** JavaScript zum Wechseln des Bereichs; nur für Kennungen aus der festen Liste. */
    fun script(route: String): String? = if (isRoute(route)) "location.hash='#/$route'" else null
}
