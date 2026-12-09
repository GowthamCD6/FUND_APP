package com.dkchitfunds

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class BackgroundNotificationJobService : JobService() {

    companion object {
        const val JOB_ID = 7701
        const val PREFS_NAME = "gdk_bg_notif_prefs"
        const val KEY_AUTH_TOKEN = "auth_token"
        const val KEY_API_URL = "api_url"
        const val KEY_SEEN_KEYS = "seen_notif_keys"

        fun schedule(context: Context) {
            try {
                val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
                val component = ComponentName(context, BackgroundNotificationJobService::class.java)
                val jobInfo = JobInfo.Builder(JOB_ID, component)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPeriodic(15 * 60 * 1000L) // Android minimum 15-minute background sync interval
                    .setPersisted(true)
                    .build()
                scheduler.schedule(jobInfo)
            } catch (_: Exception) {
            }
        }

        fun cancel(context: Context) {
            try {
                val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
                scheduler.cancel(JOB_ID)
            } catch (_: Exception) {
            }
        }
    }

    private val executor = Executors.newSingleThreadExecutor()

    override fun onStartJob(params: JobParameters?): Boolean {
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val token = prefs.getString(KEY_AUTH_TOKEN, null)
        val apiUrl = prefs.getString(KEY_API_URL, null)

        if (token.isNullOrBlank() || apiUrl.isNullOrBlank()) {
            return false
        }

        executor.execute {
            try {
                checkAndDispatchNotifications(token, apiUrl)
            } catch (_: Exception) {
            } finally {
                jobFinished(params, false)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean {
        return true
    }

    private fun checkAndDispatchNotifications(token: String, rawApiUrl: String) {
        val cleanBase = rawApiUrl.trimEnd('/')
        val url = URL("$cleanBase/user/notifications")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 10000
            readTimeout = 10000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Authorization", "Bearer $token")
        }

        val code = conn.responseCode
        if (code !in 200..299) {
            conn.disconnect()
            return
        }

        val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
        conn.disconnect()

        val root = JSONObject(body)
        if (!root.optBoolean("success", false)) return

        val dataArray: JSONArray = root.optJSONArray("data") ?: return
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existingSet = prefs.getStringSet(KEY_SEEN_KEYS, emptySet())?.toMutableSet() ?: mutableSetOf()
        val updatedSet = existingSet.toMutableSet()
        var changed = false

        // Limit burst per background wake to latest 5 unseen unread notifications
        var dispatched = 0
        for (i in 0 until dataArray.length()) {
            val item = dataArray.optJSONObject(i) ?: continue
            val isRead = item.optBoolean("is_read", false) || item.optInt("is_read", 0) == 1
            val isCleared = item.optBoolean("is_cleared", false) || item.optInt("is_cleared", 0) == 1
            if (isRead || isCleared) continue

            val key = item.optString("notification_key", "").ifBlank {
                item.optString("id", "")
            }
            if (key.isBlank() || existingSet.contains(key)) continue

            updatedSet.add(key)
            changed = true

            if (dispatched < 5) {
                val title = item.optString("title", "DK Chit Funds")
                val message = item.optString("message", "")
                val typeStr = item.optString("type", "info").lowercase()
                val channelId = when {
                    typeStr == "danger" || typeStr == "warning" || title.contains("overdue", ignoreCase = true) || title.contains("payment", ignoreCase = true) ->
                        GdkNotificationModule.CHANNEL_PAYMENTS
                    title.contains("auction", ignoreCase = true) ->
                        GdkNotificationModule.CHANNEL_AUCTIONS
                    else ->
                        GdkNotificationModule.CHANNEL_ANNOUNCEMENTS
                }
                val screen = when {
                    title.contains("auction", ignoreCase = true) -> "Portfolio"
                    typeStr == "otp_request" -> "OTPRequests"
                    else -> "Notifications"
                }

                GdkNotificationModule.postSystemNotification(
                    context = applicationContext,
                    title = title,
                    message = message,
                    channelId = channelId,
                    extrasMap = mapOf(
                        "screen" to screen,
                        "type" to typeStr,
                        "notificationKey" to key
                    )
                )
                dispatched++
            }
        }

        if (changed) {
            val trimmed = if (updatedSet.size > 200) {
                updatedSet.toList().takeLast(200).toSet()
            } else {
                updatedSet
            }
            prefs.edit().putStringSet(KEY_SEEN_KEYS, trimmed).apply()
        }
    }
}
