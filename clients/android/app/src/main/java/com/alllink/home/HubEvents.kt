package com.alllink.home

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.callbackFlow
import okhttp3.*
import org.json.JSONObject

private val client = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
    .pingInterval(18, TimeUnit.SECONDS).build()

internal fun events(base: String, token: String) = callbackFlow {
    val request = Request.Builder().url("$base/ws/v1/changes").build()
    val ws = client.newWebSocket(request, object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
            webSocket.send(JSONObject().put("token", token).toString())
        }
        override fun onMessage(webSocket: WebSocket, text: String) {
            if (runCatching { JSONObject(text).optString("type") }.getOrNull() == "changed") trySend(Unit)
        }
        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { close() }
        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) { close() }
    })
    awaitClose { ws.cancel() }
}

// Discovery never sends credentials. Require an explicit selection in the pairing sheet.
@Suppress("DEPRECATION")
internal fun discoverHubs(context: Context) = callbackFlow {
    val manager = context.getSystemService(NsdManager::class.java)
    val waiting = java.util.concurrent.ConcurrentLinkedQueue<NsdServiceInfo>()
    val resolving = java.util.concurrent.atomic.AtomicBoolean(false)
    fun resolveNext() {
        if (!resolving.compareAndSet(false, true)) return
        val info = waiting.poll()
        if (info == null) { resolving.set(false); return }
        manager.resolveService(info, object : NsdManager.ResolveListener {
            override fun onServiceResolved(service: NsdServiceInfo) {
                val host = service.host
                if (host is java.net.Inet4Address && host.isSiteLocalAddress)
                    trySend("http://"+host.hostAddress+":"+service.port)
                resolving.set(false)
                resolveNext()
            }
            override fun onResolveFailed(service: NsdServiceInfo, error: Int) {
                resolving.set(false)
                resolveNext()
            }
        })
    }
    val listener = object : NsdManager.DiscoveryListener {
        override fun onDiscoveryStarted(type: String) {}
        override fun onDiscoveryStopped(type: String) {}
        override fun onStartDiscoveryFailed(type: String, error: Int) { close() }
        override fun onStopDiscoveryFailed(type: String, error: Int) {}
        override fun onServiceLost(service: NsdServiceInfo) {}
        override fun onServiceFound(service: NsdServiceInfo) {
            waiting.add(service)
            resolveNext()
        }
    }
    manager.discoverServices("_alllink._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
    awaitClose {
        waiting.clear()
        runCatching { manager.stopServiceDiscovery(listener) }
    }
}
