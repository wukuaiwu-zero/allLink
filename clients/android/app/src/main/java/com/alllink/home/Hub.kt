package com.alllink.home

import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import org.json.JSONObject

internal class Hub(address: String, private val token: String) {
    val base = address.trim().trimEnd('/')

    init {
        val u = URI(base)
        require(
            u.scheme in setOf("http", "https") &&
                !u.host.isNullOrEmpty() &&
                u.userInfo == null &&
                u.path.isNullOrEmpty() &&
                u.fragment == null &&
                u.query == null &&
                u.port in -1..65535
        ) {
            "请输入 HTTP 或 HTTPS 中枢根地址"
        }
        require(token.length >= 16 && token.all { it.code in 33..126 }) { "密钥至少 16 位" }
    }

    fun changes() = events(base, token)
    fun credential() = token

    companion object {
        fun paired(address: String, key: String): Hub {
            if (!address.contains("#pair=")) return Hub(address, key)
            val origin = address.substringBefore("#pair=")
            val code = address.substringAfter("#pair=")
            require(code.matches(Regex("[A-Za-z0-9_-]{32}"))) { "邀请格式不正确" }
            val target = Hub(origin, code)
            val reply = target.request("v1/redeem", JSONObject().put("code", code))
            return Hub(origin, reply.getString("token"))
        }
    }

    fun getState() = Household(request("v1/state"))

    fun request(
        path: String,
        body: JSONObject? = null,
        method: String = if (body == null) "GET" else "POST",
    ): JSONObject {
        val conn = URL(base + "/api/" + path).openConnection() as HttpURLConnection
        try {
            conn.connectTimeout = 5000
            conn.readTimeout = if (path == "chat" || path.endsWith("/run")) 60000 else 16000
            conn.useCaches = false
            conn.instanceFollowRedirects = false
            conn.requestMethod = method
            if (path != "v1/redeem") conn.setRequestProperty("Authorization", "Bearer " + token)
            if (body != null) {
                val bytes = body.toString().toByteArray()
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                conn.setFixedLengthStreamingMode(bytes.size)
                conn.outputStream.use { it.write(bytes) }
            }
            val code = conn.responseCode
            if (code == 401 || code == 403) error("密钥不正确，无法配对")
            val data = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = data?.bufferedReader()?.use { it.readText() }.orEmpty()
            val result = runCatching { JSONObject(text) }.getOrNull()
            if (code !in 200..299) error(result?.optString("detail")?.take(200) ?: "中枢请求失败 ($code)")
            return result ?: error("中枢响应格式不正确")
        } finally {
            conn.disconnect()
        }
    }
}
