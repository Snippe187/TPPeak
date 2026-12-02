package io.github.snippe187.tppeak

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast

/** Startseite: Geräte im Heimnetz suchen (mDNS), Adresse von Hand eingeben, letztes Gerät öffnen. */
class MainActivity : Activity() {
    private val found = ArrayList<Found>()
    private lateinit var adapter: ArrayAdapter<String>
    private lateinit var status: TextView
    private lateinit var lastButton: Button
    private var discovery: Discovery? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = (16 * resources.displayMetrics.density).toInt()
        val prefs = getSharedPreferences("tppeak", Context.MODE_PRIVATE)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.BLACK)
            setPadding(pad, pad * 2, pad, pad)
        }
        val title = TextView(this).apply {
            setText(R.string.title)
            setTextColor(Color.rgb(255, 195, 138))
            textSize = 22f
        }
        status = TextView(this).apply {
            setText(R.string.searching)
            setTextColor(Color.rgb(199, 206, 223))
            setPadding(0, pad / 2, 0, pad / 2)
        }
        adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, ArrayList<String>())
        val list = ListView(this).apply {
            this.adapter = this@MainActivity.adapter
            setOnItemClickListener { _, _, position, _ -> open(found[position].host) }
        }
        val search = Button(this).apply {
            setText(R.string.search_again)
            setOnClickListener { startSearch() }
        }
        val input = EditText(this).apply {
            setHint(R.string.manual_hint)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setTextColor(Color.WHITE)
            setHintTextColor(Color.GRAY)
            setSingleLine()
        }
        val connect = Button(this).apply {
            setText(R.string.connect)
            setOnClickListener {
                val host = input.text.toString().trim()
                if (Hosts.isAllowedHost(host)) open(host) else Toast.makeText(this@MainActivity, R.string.bad_address, Toast.LENGTH_LONG).show()
            }
        }
        lastButton = Button(this).apply {
            val last = prefs.getString("last", null)
            if (last != null && Hosts.isAllowedHost(last)) {
                text = getString(R.string.last_device, last)
                setOnClickListener { open(last) }
            } else visibility = View.GONE
        }
        val demoButton = Button(this).apply {
            setText(R.string.demo)
            setOnClickListener { startActivity(Intent(this@MainActivity, WebActivity::class.java).putExtra(WebActivity.EXTRA_DEMO, true)) }
        }
        val note = TextView(this).apply {
            setText(R.string.privacy_note)
            setTextColor(Color.GRAY)
            textSize = 12f
            gravity = Gravity.START
            setPadding(0, pad, 0, 0)
        }

        root.addView(title)
        root.addView(status)
        root.addView(list, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
        root.addView(search)
        root.addView(input)
        root.addView(connect)
        root.addView(lastButton)
        root.addView(demoButton)
        root.addView(note)
        setContentView(root)

        discovery = Discovery(this) { device ->
            if (found.none { it.host == device.host }) {
                found.add(device)
                val mode = getString(if (device.info.mode == "ap") R.string.mode_ap else R.string.mode_router)
                val setup = if (device.info.configured) "" else " (" + getString(R.string.not_set_up) + ")"
                adapter.add("${device.name}  ·  ${device.host}\n${device.info.device} ${device.info.version}  ·  $mode$setup")
                status.text = getString(R.string.found_count, found.size)
            }
        }
    }

    override fun onStart() {
        super.onStart()
        startSearch()
    }

    override fun onStop() {
        discovery?.stop()
        super.onStop()
    }

    private fun startSearch() {
        found.clear()
        adapter.clear()
        status.setText(R.string.searching)
        discovery?.start()
    }

    private fun open(host: String) {
        getSharedPreferences("tppeak", Context.MODE_PRIVATE).edit().putString("last", host.lowercase()).apply()
        startActivity(Intent(this, WebActivity::class.java).putExtra(WebActivity.EXTRA_HOST, host))
    }
}
