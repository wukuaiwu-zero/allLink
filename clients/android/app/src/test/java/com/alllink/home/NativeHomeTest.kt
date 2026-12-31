package com.alllink.home

import java.io.File
import java.net.InetSocketAddress
import java.net.ServerSocket
import kotlin.concurrent.thread
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class NativeHomeTest {
    private val sample = File("src/main/native/demo.json").readText()

    private fun home() = Household(JSONObject(sample))

    @Test
    fun movieChangesOnlyItsThreeDevicesAndCanBeRestored() {
        val before = home()
        val next =
            before.changed("执行场景 · 观影") { h ->
                h.scenes
                    .single { it.getString("id") == "movie" }
                    .list("actions")
                    .map(::Command)
                    .forEach { h.device(it.id).demo(it) }
            }
        val restored = Household(JSONObject(next.raw.toString()))
        assertEquals("亮度 15%", restored.device("light.living_room_main").label)
        assertEquals("开合 0%", restored.device("cover.curtain").label)
        assertTrue(restored.device("switch.tv").on)
        assertFalse(before.device("switch.tv").on)
        assertEquals("执行场景 · 观影", restored.events.single().getString("message"))
    }

    @Test
    fun localAssistantRequiresUnambiguousValidatedAction() {
        val h = home()
        assertEquals(
            Command("light.living_room_main", "set_brightness", 35.0),
            h.parse("客厅主灯调到35%"),
        )
        assertEquals(Command("fan.study", "turn_on"), h.parse("打开循环扇"))
        assertEquals(Command("climate.living", "set_temperature", 24.5), h.parse("中央空调调到24.5度"))
        assertEquals("set_hvac_mode", h.parse("中央空调制冷").op)
        for (q in listOf("打开循环扇并关掉电视", "中央空调调到24.3度", "打开不存在的灯", "客厅主灯调到150%", "电视调到23度")) {
            assertTrue(q, runCatching { h.parse(q) }.isFailure)
        }
        assertFalse(h.device("fan.study").on)
    }

    @Test
    fun deviceCommandsAndEventLimit() {
        var h = home()
        for (i in 1..105) h =
            h.changed(i.toString()) {
                it.device("light.living_room_main").demo(it.parse("客厅主灯调到" + (i % 101) + "%"))
            }
        assertEquals(100, h.events.size)
        assertEquals("105", h.events.first().getString("message"))
        assertEquals("亮度 4%", h.device("light.living_room_main").label)
        assertThrows(IllegalArgumentException::class.java) {
            h.device("switch.tv").validate(Command("switch.tv", "open_cover"))
        }
    }

    @Test
    fun rejectThirdPartyPathsAndRedirects() {
        val fake = "only-for-local-tests-001"
        for (address in
            listOf(
                "http://user@host",
                "https://example.org/api",
                "https://example.org?x=y",
                "file:///tmp/a",
            )) assertTrue(runCatching { Hub(address, fake) }.isFailure)
        ServerSocket().use { server ->
            server.bind(InetSocketAddress("127.0.0.1", 0))
            server.soTimeout = 5000
            val requests = mutableListOf<List<String>>()
            val worker = thread {
                repeat(2) { i ->
                    server.accept().use { connection ->
                        val reader = connection.getInputStream().bufferedReader()
                        requests.add(
                            generateSequence { reader.readLine() }
                                .takeWhile { it.isNotEmpty() }
                                .toList()
                        )
                        val body = if (i == 0) sample else ""
                        val status = if (i == 0) "200 OK" else "302 Found\r\nLocation: /not-allowed"
                        val header =
                            "HTTP/1.1 " +
                                status +
                                "\r\nConnection: close\r\nContent-Length: " +
                                body.toByteArray().size +
                                "\r\n\r\n"
                        connection.getOutputStream().write((header + body).toByteArray())
                    }
                }
            }
            val hub = Hub("http://127.0.0.1:" + server.localPort + "/", fake)
            assertEquals(10, hub.getState().devices.size)
            val failure = runCatching { hub.request("elsewhere") }.exceptionOrNull()
            worker.join(5000)
            assertTrue(failure?.message.orEmpty().contains("302"))
            assertEquals(2, requests.size)
            assertTrue(requests.all { "Authorization: Bearer " + fake in it })
            assertEquals("GET /api/v1/state HTTP/1.1", requests.first().first())
        }
    }
}
