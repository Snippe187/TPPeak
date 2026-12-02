package io.github.snippe187.tppeak

/**
 * Demo-Modus: Die Weboberfläche liegt als Dateien in der App und läuft mit erfundenen Daten, ganz ohne Gerät und ohne Netz.
 * Die App tut dann so, als läge die Oberfläche unter http://demo.lan/; jede Anfrage dorthin wird aus den App-Dateien beantwortet.
 */
object Demo {
    const val HOST = "demo.lan"

    private val safePath = Regex("^/[A-Za-z0-9._/-]*$")

    private val types = mapOf(
        "html" to "text/html", "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css", "svg" to "image/svg+xml",
        "png" to "image/png", "json" to "application/json",
    )

    /**
     * Pfad einer Anfrage an die Datei in den App-Assets, oder null bei allem, was nicht erlaubt ist (unsichere Zeichen, "..", unbekannter Typ).
     * "/" ergibt die Startseite, "/demo-boot.js" die Demo-Startdatei, alles andere liegt unter "www/".
     */
    fun assetPath(path: String?): String? {
        if (path == null || path.length > 200 || !safePath.matches(path) || path.contains("..") || path.contains("//")) return null
        if (path == "/") return "www/index.html"
        if (path == "/demo-boot.js") return "demo/demo-boot.js"
        if (type(path) == null) return null
        return "www$path"
    }

    fun type(path: String): String? = types[path.substringAfterLast('.', "").lowercase()]

    /** Die Startseite startet im Demo-Modus über demo-boot.js statt direkt über js/app.js. */
    fun patchIndex(html: String): String =
        html.replace("<script type=\"module\" src=\"js/app.js\"></script>", "<script type=\"module\" src=\"demo-boot.js\"></script>")
}
