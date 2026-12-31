package com.alllink.home

import android.app.Application
import android.content.Context
import android.widget.Toast
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.alllink.home.scan.HOME_PLAN
import com.alllink.home.scan.ScanStore
import com.alllink.home.space.Plan
import java.io.IOException
import java.util.UUID
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject

internal class HomeState(app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("native-home", Context.MODE_PRIVATE)
    private val sample = app.assets.open("demo.json").bufferedReader().use { it.readText() }

    private fun demo(): Household {
        val saved = JSONObject(prefs.getString("demo", sample)!!)
        val old = saved.list("devices").associateBy { it.getString("entity_id") }
        for (row in JSONObject(sample).list("devices")) {
            val d = old[row.getString("entity_id")]
            if (d == null) saved.getJSONArray("devices").put(row)
            else d.put("product", row.get("product")).put("pose", row.get("pose"))
        }
        return Household(saved)
    }

    var hub by
        mutableStateOf(
            runCatching { Hub(prefs.getString("address", "")!!, prefs.getString("token", "")!!) }
                .getOrNull()
        )
        private set

    var home by mutableStateOf(if (hub == null) demo() else null)
        private set

    var error by mutableStateOf("")
    var page by mutableIntStateOf(0)
    var filter by mutableStateOf("")
    var active by mutableStateOf("")
    var dialog by mutableStateOf("")
    var target by mutableStateOf("")
    var confirmation by mutableStateOf("")
    var confirmAction: () -> Unit = {}
    var busy by mutableStateOf(false)
        private set

    var theme by mutableStateOf(prefs.getString("theme", "跟随系统")!!)
    var liquid by mutableStateOf(prefs.getBoolean("liquid", true))
    var mode by mutableIntStateOf(prefs.getInt("mode", 0))
    var localPlan by mutableStateOf(Plan.example())
    var preferLocal by mutableStateOf(false)
    val plan get() = if (preferLocal) localPlan else home?.shared ?: localPlan
    val owner get() = home?.raw?.optString("role","owner") == "owner"

    fun publish() {
        val revision = home?.raw?.optInt("layout_revision") ?: return
        val scan = localPlan.survey ?: return
        ask("将本机户型共享到中枢，替换现有共享户型和设备定位？不含照片。") {
            request {
                val link = hub ?: return@request
                val layout = JSONObject().put("survey", scan).put("bindings", JSONArray())
                withContext(Dispatchers.IO) {
                    link.request("v1/layout", JSONObject().put("revision", revision).put("layout",layout), "PUT")
                }
                preferLocal = false
                readRemote(link)
            }
        }
    }
    var focus by mutableStateOf("")
    var hubs by mutableStateOf(emptyList<JSONObject>())
    var speakers by mutableStateOf(emptyList<JSONObject>())
    val messages = mutableStateListOf<String>()
    val available
        get() = error.isEmpty() && home != null

    val writable
        get() = available && home?.readOnly == false

    val title
        get() =
            when {
                hub == null -> "体验家庭"
                !available -> if (error.isEmpty()) "连接中" else "连接中断"
                home?.real == false -> "模拟中枢"
                home?.readOnly == true -> "只读接入"
                else -> "中枢在线"
            }

    private var planRead: Job? = null

    fun saveStyle() {
        prefs
            .edit()
            .putString("theme", theme)
            .putBoolean("liquid", liquid)
            .putInt("mode", mode)
            .apply()
    }

    fun selectMode(next: Int) {
        mode = next
        saveStyle()
    }

    fun readPlan(open: Boolean = false) {
        val app = getApplication<Application>()
        val id = app.getSharedPreferences("scan", 0).getString(HOME_PLAN, null)
        if (id == null && localPlan.sample) return
        planRead?.cancel()
        planRead =
            viewModelScope.launch {
                val result =
                    withContext(Dispatchers.IO) {
                        if (id == null) null
                        else runCatching { Plan.from(ScanStore(app).project(id).data) }.getOrNull()
                    }
                if (result == null) {
                    localPlan = Plan.example()
                    focus = ""
                    selectMode(0)
                    if (id != null) notifyUser("该户型暂时无法预览，原项目已保留")
                } else {
                    if (open || result.id != plan.id) focus = ""
                    localPlan = result
                    if (open) preferLocal = true
                    if (open) {
                        page = 0
                        filter = ""
                        dialog = ""
                        selectMode(2)
                    }
                }
            }
    }

    fun notifyUser(text: String) = Toast.makeText(getApplication(), text, Toast.LENGTH_SHORT).show()

    fun show(key: String, id: String = "") {
        if (!busy) {
            target = id
            dialog = key
        }
    }

    fun ask(message: String, action: () -> Unit) {
        confirmation = message
        confirmAction = action
    }

    fun close() {
        dialog = ""
        confirmation = ""
        confirmAction = {}
    }

    private fun resetPage() {
        preferLocal = false
        filter = ""
        page = 0
        active = ""
        close()
        messages.clear()
        hubs = emptyList()
        speakers = emptyList()
    }

    fun reset() {
        if (hub != null || busy) return
        prefs.edit().remove("demo").apply()
        home = demo()
        resetPage()
    }

    fun disconnect() {
        if (busy) return
        prefs.edit().remove("address").remove("token").apply()
        hub = null
        home = demo()
        error = ""
        resetPage()
    }

    private fun request(work: suspend () -> Unit) {
        if (busy) return
        busy = true
        viewModelScope.launch {
            try {
                work()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                notifyUser(problem(e))
            } finally {
                busy = false
            }
        }
    }

    private fun problem(e: Exception) =
        when (e) {
            is IOException -> "无法连接中枢，请检查地址和网络"
            else -> e.message?.take(150) ?: "请求失败"
        }

    fun pair(address: String, key: String, remember: Boolean) = request {
        val next = withContext(Dispatchers.IO) { Hub.paired(address.trim(), key.trim()) }
        val snapshot = withContext(Dispatchers.IO) { next.getState() }
        prefs
            .edit()
            .putString("address", next.base.takeIf { remember })
            .putString("token", next.credential().takeIf { remember })
            .apply()
        hub = next
        home = snapshot
        error = ""
        resetPage()
        notifyUser(title)
    }

    private suspend fun readRemote(link: Hub) {
        try {
            val snapshot = withContext(Dispatchers.IO) { link.getState() }
            if (snapshot.raw.optInt("layout_revision") != home?.raw?.optInt("layout_revision")) focus = ""
            home = snapshot
            error = ""
            if (snapshot.devices.none { it.room == filter }) filter = ""
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            error = problem(e)
            home = null
            active = ""
            close()
        }
    }

    fun refresh(silent: Boolean = false) {
        val link = hub
        if (link == null) {
            if (!silent) notifyUser("体验家庭已刷新")
            return
        }
        if (silent && (dialog.isNotEmpty() || confirmation.isNotEmpty())) return
        request {
            readRemote(link)
            if (!silent) notifyUser(error.ifBlank { "状态已刷新" })
        }
    }

    private fun change(
        message: String,
        path: String,
        payload: JSONObject?,
        method: String = "POST",
        scene: String = "",
        roomChange: Boolean = false,
        update: (Household) -> Unit,
    ) {
        val current = home ?: return
        if (!(writable || (roomChange && available))) return
        request {
            val link = hub
            var status = message
            active = ""
            if (link == null) {
                val changed = current.changed(message, update)
                prefs.edit().putString("demo", changed.raw.toString()).apply()
                home = changed
                active = scene
            } else {
                val reply =
                    try {
                        withContext(Dispatchers.IO) { link.request(path, payload, method) }
                    } catch (e: IOException) {
                        readRemote(link)
                        error("操作结果未确认，请先刷新核对")
                    }
                readRemote(link)
                status = reply.optString("message", message)
                if (!reply.optBoolean("ok", true)) status = reply.optString("message", "执行失败，请检查设备")
                else if (
                    available &&
                        reply.optJSONArray("pending")?.length().let { it == null || it == 0 }
                )
                    active = scene
                if (!available) status += " · 状态未确认"
            }
            if (roomChange) filter = ""
            if (page == 2) messages.add(status)
            close()
            notifyUser(status)
        }
    }

    fun send(cmd: Command) {
        val device = home?.device(cmd.id) ?: return
        runCatching { device.validate(cmd) }
            .onFailure {
                notifyUser(it.message.orEmpty())
                return
            }
        change(device.describe(cmd), "smart-home/command", cmd.json()) {
            it.device(cmd.id).demo(cmd)
        }
    }

    fun assign(id: String, room: String) {
        val name = room.trim().ifBlank { "未分配" }
        change(
            "移至" + name,
            "v1/room",
            JSONObject().put("entity_id", id).put("room", name),
            "PUT",
            roomChange = true,
        ) {
            it.device(id).raw.put("room", name)
        }
    }

    fun runScene(s: JSONObject) {
        val id = s.getString("id")
        change(
            "执行场景 · " + s.getString("name"),
            "v1/scenes/" + android.net.Uri.encode(id) + "/run",
            JSONObject(),
            scene = id,
        ) { copy ->
            s.list("actions").map(::Command).forEach { cmd -> copy.device(cmd.id).demo(cmd) }
        }
    }

    fun scene(id: String, body: JSONObject?) {
        val method =
            when {
                body == null -> "DELETE"
                id.isNotEmpty() -> "PUT"
                else -> "POST"
            }
        val path = "v1/scenes" + if (id.isEmpty()) "" else "/" + android.net.Uri.encode(id)
        change(if (body == null) "已删除场景" else "已保存场景", path, body, method) { copy ->
            val list = copy.scenes.toMutableList()
            val index = list.indexOfFirst { it.getString("id") == id }
            if (body == null) list.removeAt(index)
            else {
                val item =
                    JSONObject(body.toString())
                        .put("id", id.ifEmpty { UUID.randomUUID().toString() })
                if (index < 0) list.add(item) else list[index] = item
            }
            copy.raw.put("scenes", JSONArray(list))
        }
    }

    fun prompt(query: String, server: Boolean) {
        val h = home ?: return
        val q = query.trim()
        if (q.isEmpty() || busy) return
        messages.add("我  ·  " + q)
        if (!writable) {
            messages.add("只读或离线状态，无法执行")
            return
        }
        if (server && hub != null && h.raw.optBoolean("llm")) {
            ask("把该指令发送给中枢模型？模型可能直接操作真实设备。\n" + q) {
                external("chat", JSONObject().put("message", q).put("source", "android"))
            }
            return
        }
        val matches = h.scenes.filter { it.optString("name") == q }
        if (matches.size == 1) {
            ask("执行场景「" + q + "」？") { runScene(matches.first()) }
            return
        }
        runCatching { h.parse(q) }
            .onSuccess { cmd -> ask(h.device(cmd.id).describe(cmd)) { send(cmd) } }
            .onFailure { messages.add(it.message ?: "请再试一次") }
    }

    fun discover() = request {
        val link = hub ?: return@request
        val results =
            withContext(Dispatchers.IO) {
                listOf("computers", "homepod/discover").map { p ->
                    runCatching { link.request(p).list("devices") }
                }
            }
        hubs = results[0].getOrNull().orEmpty()
        speakers = results[1].getOrNull().orEmpty()
        notifyUser(
            if (results.any { it.isFailure }) "部分设备扫描失败"
            else "找到 " + (hubs.size + speakers.size) + " 台设备"
        )
    }

    fun external(path: String, json: JSONObject) = request {
        val link = hub ?: return@request
        val result = withContext(Dispatchers.IO) { link.request(path, json) }
        if (path == "chat") {
            messages.add(result.optString("reply", "请核对执行结果"))
            readRemote(link)
        } else notifyUser(result.optString("message", "请核对设备状态"))
        close()
    }
}
