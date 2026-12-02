package io.github.snippe187.tppeak

import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.transition.AutoTransition
import android.transition.TransitionManager
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/** Startseite: Geräte im Heimnetz suchen (mDNS), Adresse von Hand eingeben, letztes Gerät öffnen, Demo ansehen. */
class MainActivity : Activity() {
    private val found = ArrayList<Found>()
    private val main = Handler(Looper.getMainLooper())
    private lateinit var cards: LinearLayout
    private lateinit var status: TextView
    private lateinit var emptyCard: View
    private lateinit var pulse: View
    private lateinit var content: LinearLayout
    private var pulseAnimator: ObjectAnimator? = null
    private var discovery: Discovery? = null
    private val showEmpty = Runnable { if (found.isEmpty()) fadeIn(emptyCard) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Ui.BG
        window.navigationBarColor = Ui.BG2
        val pad = Ui.dp(this, 20)
        val prefs = getSharedPreferences("tppeak", Context.MODE_PRIVATE)

        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, Ui.dp(this@MainActivity, 28), pad, pad)
        }
        val scroll = ScrollView(this).apply {
            background = Ui.page()
            isFillViewport = true
            overScrollMode = View.OVER_SCROLL_NEVER
            addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }

        // Kopf: Logo, Name, Suchstatus mit pulsierendem Punkt
        val header = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        header.addView(ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams(Ui.dp(this@MainActivity, 48), Ui.dp(this@MainActivity, 48))
            clipToOutline = true
            background = Ui.rounded(this@MainActivity, Ui.BG2, 14)
        })
        header.addView(TextView(this).apply {
            text = getString(R.string.app_name).uppercase()
            setTextColor(Ui.SAND)
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
            letterSpacing = 0.25f
            setPadding(Ui.dp(this@MainActivity, 14), 0, 0, 0)
        })
        content.addView(header)

        val statusRow = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, Ui.dp(this@MainActivity, 22), 0, Ui.dp(this@MainActivity, 10))
        }
        pulse = Ui.dot(this, Ui.YELLOW, 10)
        status = TextView(this).apply {
            setText(R.string.searching)
            setTextColor(Ui.MUTED)
            textSize = 15f
            setPadding(Ui.dp(this@MainActivity, 10), 0, 0, 0)
        }
        statusRow.addView(pulse)
        statusRow.addView(status)
        content.addView(statusRow)

        // Zuletzt verwendetes Gerät (falls vorhanden) als erste Karte
        val last = prefs.getString("last", null)
        if (last != null && Hosts.isAllowedHost(last)) {
            content.addView(sectionLabel(getString(R.string.last_used)))
            content.addView(deviceCard(last, getString(R.string.last_device_hint), emptyList(), true))
        }

        content.addView(sectionLabel(getString(R.string.nearby)))
        cards = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        content.addView(cards)

        emptyCard = TextView(this).apply {
            setText(R.string.none_found)
            setTextColor(Ui.MUTED)
            textSize = 14f
            setPadding(Ui.dp(this@MainActivity, 16), Ui.dp(this@MainActivity, 14), Ui.dp(this@MainActivity, 16), Ui.dp(this@MainActivity, 14))
            background = Ui.rounded(this@MainActivity, Color.TRANSPARENT, 16, Ui.EDGE, 1)
            visibility = View.GONE
        }
        content.addView(emptyCard, cardParams())

        val search = outlineButton(getString(R.string.search_again)) { startSearch() }
        content.addView(search, cardParams())
        content.addView(manualEntry(), cardParams())

        // Demo: die auffällige Sonnen-Schaltfläche
        val demo = Button(this).apply {
            setText(R.string.demo)
            isAllCaps = false
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.BLACK)
            background = Ui.ripple(Ui.sun(this@MainActivity, 18), 0x44000000)
            minimumHeight = Ui.dp(this@MainActivity, 56)
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                startActivity(Intent(this@MainActivity, WebActivity::class.java).putExtra(WebActivity.EXTRA_DEMO, true))
                @Suppress("DEPRECATION") overridePendingTransition(R.anim.slide_in, R.anim.fade_out)
            }
        }
        Ui.pressable(demo)
        content.addView(demo, cardParams(top = 20))

        content.addView(TextView(this).apply {
            setText(R.string.privacy_note)
            setTextColor(Color.GRAY)
            textSize = 12f
            setPadding(0, Ui.dp(this@MainActivity, 16), 0, 0)
        })
        setContentView(scroll)

        // Einstieg: Kopf und Bereiche erscheinen nacheinander
        val parts = (0 until content.childCount).map { content.getChildAt(it) }.filter { it.visibility == View.VISIBLE }
        parts.forEachIndexed { index, view -> Ui.appear(view, 60L * index, 20) }

        discovery = Discovery(this) { device ->
            if (found.none { it.host == device.host }) {
                found.add(device)
                TransitionManager.beginDelayedTransition(content, AutoTransition().setDuration(280))
                emptyCard.visibility = View.GONE
                val mode = getString(if (device.info.mode == "ap") R.string.mode_ap else R.string.mode_router)
                val chips = listOf(device.info.device, device.info.version, mode) +
                    (if (device.info.configured) emptyList() else listOf(getString(R.string.not_set_up)))
                val card = deviceCard(device.host, device.name, chips, false)
                cards.addView(card, cardParams())
                Ui.appear(card, 0, 28)
                card.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                status.text = getString(R.string.found_count, found.size)
            }
        }
    }

    override fun onStart() {
        super.onStart()
        startSearch()
        startPulse()
    }

    override fun onStop() {
        discovery?.stop()
        pulseAnimator?.cancel()
        main.removeCallbacks(showEmpty)
        super.onStop()
    }

    private fun startSearch() {
        TransitionManager.beginDelayedTransition(content, AutoTransition().setDuration(250))
        found.clear()
        cards.removeAllViews()
        emptyCard.visibility = View.GONE
        status.setText(R.string.searching)
        main.removeCallbacks(showEmpty)
        main.postDelayed(showEmpty, 6000)
        discovery?.start()
    }

    private fun startPulse() {
        pulseAnimator?.cancel()
        pulseAnimator = ObjectAnimator.ofPropertyValuesHolder(
            pulse,
            PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.7f),
            PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 1.7f),
            PropertyValuesHolder.ofFloat(View.ALPHA, 1f, 0.25f),
        ).apply {
            duration = 900
            repeatCount = ObjectAnimator.INFINITE
            repeatMode = ObjectAnimator.REVERSE
            interpolator = AccelerateDecelerateInterpolator()
            start()
        }
    }

    private fun fadeIn(view: View) {
        view.alpha = 0f
        view.visibility = View.VISIBLE
        view.animate().alpha(1f).setDuration(400).start()
    }

    private fun cardParams(top: Int = 10) =
        LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            .apply { topMargin = Ui.dp(this@MainActivity, top) }

    private fun sectionLabel(text: String) = TextView(this).apply {
        this.text = text.uppercase()
        setTextColor(Ui.SAND)
        textSize = 12f
        letterSpacing = 0.12f
        typeface = Typeface.DEFAULT_BOLD
        setPadding(0, Ui.dp(this@MainActivity, 14), 0, 0)
    }

    private fun outlineButton(label: String, onClick: () -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        setTextColor(Color.WHITE)
        background = Ui.ripple(Ui.rounded(this@MainActivity, Color.TRANSPARENT, 16, Ui.EDGE, 1))
        minimumHeight = Ui.dp(this@MainActivity, 52)
        setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            onClick()
        }
        Ui.pressable(this)
    }

    /** Eine Gerätekarte: Statuspunkt, Name, Adresse, Chips für Modell, Version und Betriebsart. */
    private fun deviceCard(host: String, title: String, chips: List<String>, recent: Boolean): View {
        val row = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(Ui.dp(this@MainActivity, 16), Ui.dp(this@MainActivity, 14), Ui.dp(this@MainActivity, 16), Ui.dp(this@MainActivity, 14))
            background = Ui.ripple(Ui.rounded(this@MainActivity, Ui.TILE, 18, Ui.EDGE, 1))
            isClickable = true
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                open(host)
            }
        }
        row.addView(Ui.dot(this, if (recent) Ui.YELLOW else Ui.GREEN))
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(Ui.dp(this@MainActivity, 14), 0, 0, 0)
        }
        column.addView(TextView(this).apply {
            text = title
            setTextColor(Color.WHITE)
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
        })
        column.addView(TextView(this).apply {
            text = host
            setTextColor(Ui.MUTED)
            textSize = 13f
        })
        if (chips.isNotEmpty()) {
            val chipRow = LinearLayout(this).apply { setPadding(0, Ui.dp(this@MainActivity, 8), 0, 0) }
            chips.forEach { chipRow.addView(Ui.chip(this, it), LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { rightMargin = Ui.dp(this@MainActivity, 6) }) }
            column.addView(chipRow)
        }
        row.addView(column, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        row.addView(TextView(this).apply {
            text = "›"
            setTextColor(Ui.ORANGE)
            textSize = 26f
        })
        Ui.pressable(row)
        return row
    }

    /** Einklappbare Adresseingabe: Antippen klappt sie weich auf. */
    private fun manualEntry(): View {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val form = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            setPadding(0, Ui.dp(this@MainActivity, 10), 0, 0)
        }
        val input = EditText(this).apply {
            setHint(R.string.manual_hint)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setTextColor(Color.WHITE)
            setHintTextColor(Color.GRAY)
            setSingleLine()
            background = Ui.rounded(this@MainActivity, Ui.TILE, 14, Ui.EDGE, 1)
            setPadding(Ui.dp(this@MainActivity, 14), Ui.dp(this@MainActivity, 12), Ui.dp(this@MainActivity, 14), Ui.dp(this@MainActivity, 12))
        }
        form.addView(input)
        form.addView(outlineButton(getString(R.string.connect)) {
            val host = input.text.toString().trim()
            if (Hosts.isAllowedHost(host)) open(host) else Toast.makeText(this, R.string.bad_address, Toast.LENGTH_LONG).show()
        }, cardParams())
        val toggle = outlineButton(getString(R.string.enter_address)) {
            TransitionManager.beginDelayedTransition(content, AutoTransition().setDuration(260))
            form.visibility = if (form.visibility == View.GONE) View.VISIBLE else View.GONE
        }
        box.addView(toggle)
        box.addView(form)
        return box
    }

    private fun open(host: String) {
        getSharedPreferences("tppeak", Context.MODE_PRIVATE).edit().putString("last", host.lowercase()).apply()
        startActivity(Intent(this, WebActivity::class.java).putExtra(WebActivity.EXTRA_HOST, host))
        @Suppress("DEPRECATION") overridePendingTransition(R.anim.slide_in, R.anim.fade_out)
    }
}
