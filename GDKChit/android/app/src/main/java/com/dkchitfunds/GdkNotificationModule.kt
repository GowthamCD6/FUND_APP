package com.dkchitfunds

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

class GdkNotificationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val notificationIdCounter = AtomicInteger(1000)

    companion object {
        const val MODULE_NAME = "GdkNotification"
        // Versioned channel IDs (Android channels are immutable once created)
        const val CHANNEL_AUCTIONS = "gdk_auctions_v3"
        const val CHANNEL_PAYMENTS = "gdk_payments_v3"
        const val CHANNEL_ANNOUNCEMENTS = "gdk_announcements_v3"

        private var instance: GdkNotificationModule? = null
        private var pendingIntentData: WritableMap? = null
        private const val DEDUP_WINDOW_MS = 3_600_000L
        private const val KEY_SEEN_SIGS = "seen_notif_sigs"
        private val recentNotifications = ConcurrentHashMap<String, Long>()
        private val dedupLock = Any()

        private fun cleanNotificationText(input: String): String {
            return input.replace(Regex("[\\x{1F300}-\\x{1FAFF}\\x{2600}-\\x{27BF}\\x{FE0F}]"), "").trim()
        }

        fun markKeysSeenInPrefs(context: Context, keys: List<String>) {
            if (keys.isEmpty()) return
            try {
                val prefs = context.getSharedPreferences(BackgroundNotificationJobService.PREFS_NAME, Context.MODE_PRIVATE)
                val existing = prefs.getStringSet(BackgroundNotificationJobService.KEY_SEEN_KEYS, emptySet())?.toMutableSet()
                    ?: mutableSetOf()
                var changed = false
                for (rawKey in keys) {
                    val trimmed = rawKey.trim()
                    if (trimmed.isNotEmpty() && existing.add(trimmed)) {
                        changed = true
                    }
                }
                if (changed) {
                    val trimmedSet = if (existing.size > 200) existing.toList().takeLast(200).toSet() else existing
                    prefs.edit().putStringSet(BackgroundNotificationJobService.KEY_SEEN_KEYS, trimmedSet).apply()
                }
            } catch (_: Exception) {
            }
        }

        fun postSystemNotification(
            context: Context,
            title: String,
            message: String,
            channelId: String?,
            extrasMap: Map<String, Any?> = emptyMap()
        ): Int {
            ensureChannelsExist(context)

            val targetChannel = when (channelId) {
                CHANNEL_AUCTIONS, "gdk_auctions", "gdk_auctions_v2" -> CHANNEL_AUCTIONS
                CHANNEL_PAYMENTS, "gdk_payments", "gdk_payments_v2" -> CHANNEL_PAYMENTS
                else -> CHANNEL_ANNOUNCEMENTS
            }

            val cleanTitle = cleanNotificationText(title).ifBlank { "DK Chit Funds Notice" }
            val cleanMessage = cleanNotificationText(message)
            val notifKey = extrasMap["notificationKey"]?.toString()?.trim().orEmpty()
            val contentSig = "$targetChannel|${cleanTitle.lowercase()}|${cleanMessage.lowercase()}".hashCode().toString()
            val nowMs = System.currentTimeMillis()

            synchronized(dedupLock) {
                recentNotifications.entries.removeIf { nowMs - it.value > DEDUP_WINDOW_MS }

                val prefs = context.getSharedPreferences(BackgroundNotificationJobService.PREFS_NAME, Context.MODE_PRIVATE)
                if (notifKey.isNotEmpty()) {
                    val seenSet = prefs.getStringSet(BackgroundNotificationJobService.KEY_SEEN_KEYS, emptySet()) ?: emptySet()
                    if (seenSet.contains(notifKey) || recentNotifications.containsKey("key:$notifKey")) {
                        return -1
                    }
                }

                val seenSigs = prefs.getStringSet(KEY_SEEN_SIGS, emptySet()) ?: emptySet()
                val persistedSigEntry = seenSigs.firstOrNull { it.startsWith("$contentSig:") }
                val persistedTs = persistedSigEntry?.substringAfter(':')?.toLongOrNull() ?: 0L
                val lastContentAt = recentNotifications["sig:$contentSig"] ?: persistedTs
                if (lastContentAt > 0L && (nowMs - lastContentAt) < DEDUP_WINDOW_MS) {
                    if (notifKey.isNotEmpty()) {
                        markKeysSeenInPrefs(context, listOf(notifKey))
                    }
                    return -1
                }

                recentNotifications["sig:$contentSig"] = nowMs
                val updatedSigs = seenSigs
                    .filter { entry ->
                        val ts = entry.substringAfter(':').toLongOrNull() ?: 0L
                        (nowMs - ts) < DEDUP_WINDOW_MS && !entry.startsWith("$contentSig:")
                    }
                    .toMutableSet()
                updatedSigs.add("$contentSig:$nowMs")
                prefs.edit().putStringSet(KEY_SEEN_SIGS, updatedSigs.toList().takeLast(100).toSet()).apply()

                if (notifKey.isNotEmpty()) {
                    recentNotifications["key:$notifKey"] = nowMs
                    markKeysSeenInPrefs(context, listOf(notifKey))
                }
            }

            val notifTag = if (notifKey.isNotEmpty()) notifKey else contentSig
            val notificationId = (notifTag.hashCode() and 0x7fffffff).coerceAtLeast(1000)
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("from_gdk_notification", true)
                putExtra("notification_id", notificationId)
                putExtra("title", cleanTitle)
                putExtra("message", cleanMessage)

                for ((key, value) in extrasMap) {
                    when (value) {
                        is String -> putExtra(key, value)
                        is Boolean -> putExtra(key, value)
                        is Number -> putExtra(key, value.toString())
                        null -> {}
                        else -> putExtra(key, value.toString())
                    }
                }
            }

            val pendingIntent = PendingIntent.getActivity(
                context,
                notificationId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val smallIconResId = context.resources.getIdentifier(
                "ic_launcher",
                "mipmap",
                context.packageName
            ).let { if (it != 0) it else android.R.drawable.ic_dialog_info }

            val builder = NotificationCompat.Builder(context, targetChannel)
                .setSmallIcon(smallIconResId)
                .setContentTitle(cleanTitle)
                .setContentText(cleanMessage)
                .setStyle(NotificationCompat.BigTextStyle().bigText(cleanMessage))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_LIGHTS or NotificationCompat.DEFAULT_VIBRATE)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                builder.setSound(getCustomSoundUri(context))
            }

            if (targetChannel == CHANNEL_AUCTIONS) {
                builder.setCategory(NotificationCompat.CATEGORY_EVENT)
            } else if (targetChannel == CHANNEL_PAYMENTS) {
                builder.setCategory(NotificationCompat.CATEGORY_REMINDER)
            }

            NotificationManagerCompat.from(context).notify(notifTag, notificationId, builder.build())
            return notificationId
        }

        private fun getCustomSoundUri(context: Context): Uri {
            return try {
                Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/${R.raw.dk_notification}")
            } catch (_: Exception) {
                RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            }
        }

        fun ensureChannelsExist(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val notificationManager =
                    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

                val legacyChannels = listOf(
                    "gdk_auctions", "gdk_payments", "gdk_announcements",
                    "gdk_auctions_v2", "gdk_payments_v2", "gdk_announcements_v2"
                )
                for (legacyId in legacyChannels) {
                    try {
                        notificationManager.deleteNotificationChannel(legacyId)
                    } catch (_: Exception) {
                    }
                }

                val customSoundUri = getCustomSoundUri(context)
                val audioAttributes = AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build()

                val auctionChannel = NotificationChannel(
                    CHANNEL_AUCTIONS,
                    "Live Auction Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "High-priority alerts when chit auctions go live, bidding starts, or concludes."
                    enableLights(true)
                    lightColor = Color.parseColor("#6B46C1")
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 320, 140, 320)
                    setSound(customSoundUri, audioAttributes)
                }

                val paymentChannel = NotificationChannel(
                    CHANNEL_PAYMENTS,
                    "Payment & Overdue Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Daily overdue reminders, payment due dates, and receipt confirmations."
                    enableLights(true)
                    lightColor = Color.parseColor("#E5C158")
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 260, 120, 260)
                    setSound(customSoundUri, audioAttributes)
                }

                val announcementChannel = NotificationChannel(
                    CHANNEL_ANNOUNCEMENTS,
                    "DK Chit Bot & Announcements",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Real-time DK Chit Bot updates, chat alerts, and general announcements."
                    enableLights(true)
                    lightColor = Color.parseColor("#6B46C1")
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 220, 100, 220)
                    setSound(customSoundUri, audioAttributes)
                }

                notificationManager.createNotificationChannels(
                    listOf(auctionChannel, paymentChannel, announcementChannel)
                )
            }
        }

        fun handleNotificationIntent(intent: Intent?) {
            if (intent == null) return
            val extras: Bundle = intent.extras ?: return

            if (extras.getBoolean("from_gdk_notification", false) || extras.containsKey("screen")) {
                val data = Arguments.createMap()
                for (key in extras.keySet()) {
                    val value = extras.get(key)
                    when (value) {
                        is String -> data.putString(key, value)
                        is Int -> data.putInt(key, value)
                        is Boolean -> data.putBoolean(key, value)
                        is Double -> data.putDouble(key, value)
                        is Long -> data.putDouble(key, value.toDouble())
                        null -> {}
                        else -> data.putString(key, value.toString())
                    }
                }

                instance?.emitEvent("onNotificationOpened", data) ?: run {
                    pendingIntentData = data
                }
            }
        }
    }

    init {
        instance = this
        createNotificationChannels()
    }

    override fun getName(): String = MODULE_NAME

    private fun emitEvent(eventName: String, params: Any?) {
        if (reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                ?.emit(eventName, params)
        }
    }

    @ReactMethod
    fun addListener(eventName: String?) {
        // Required for React Native's NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int?) {
        // Required for React Native's NativeEventEmitter
    }

    /**
     * Create versioned notification channels with explicit sounds, vibration, and lights.
     * Deletes legacy channels if present.
     */
    private fun createNotificationChannels() {
        ensureChannelsExist(reactContext.applicationContext)
    }

    @ReactMethod
    fun setBackgroundAuth(token: String?, apiUrl: String?) {
        val context = reactContext.applicationContext
        val prefs = context.getSharedPreferences(BackgroundNotificationJobService.PREFS_NAME, Context.MODE_PRIVATE)
        if (!token.isNullOrBlank() && !apiUrl.isNullOrBlank()) {
            prefs.edit()
                .putString(BackgroundNotificationJobService.KEY_AUTH_TOKEN, token)
                .putString(BackgroundNotificationJobService.KEY_API_URL, apiUrl)
                .apply()
            BackgroundNotificationJobService.schedule(context)
        }
    }

    @ReactMethod
    fun clearBackgroundAuth() {
        val context = reactContext.applicationContext
        val prefs = context.getSharedPreferences(BackgroundNotificationJobService.PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .remove(BackgroundNotificationJobService.KEY_AUTH_TOKEN)
            .remove(BackgroundNotificationJobService.KEY_API_URL)
            .remove(BackgroundNotificationJobService.KEY_SEEN_KEYS)
            .apply()
        recentNotifications.clear()
        BackgroundNotificationJobService.cancel(context)
    }

    @ReactMethod
    fun markNotificationKeysSeen(keys: ReadableArray?) {
        if (keys == null) return
        val list = mutableListOf<String>()
        for (i in 0 until keys.size()) {
            val valStr = keys.getString(i)
            if (!valStr.isNullOrBlank()) {
                list.add(valStr)
            }
        }
        markKeysSeenInPrefs(reactContext.applicationContext, list)
    }

    @ReactMethod
    fun displayNotification(
        title: String,
        message: String,
        channelId: String?,
        data: ReadableMap?,
        promise: Promise
    ) {
        try {
            val extrasMap = mutableMapOf<String, Any?>()
            data?.let { readableMap ->
                val iterator = readableMap.keySetIterator()
                while (iterator.hasNextKey()) {
                    val key = iterator.nextKey()
                    when (readableMap.getType(key)) {
                        ReadableType.String -> extrasMap[key] = readableMap.getString(key)
                        ReadableType.Number -> extrasMap[key] = readableMap.getDouble(key).toString()
                        ReadableType.Boolean -> extrasMap[key] = readableMap.getBoolean(key)
                        else -> extrasMap[key] = readableMap.getString(key)
                    }
                }
            }

            val notificationId = postSystemNotification(
                context = reactContext.applicationContext,
                title = title,
                message = message,
                channelId = channelId,
                extrasMap = extrasMap
            )

            val result = Arguments.createMap()
            result.putInt("notificationId", notificationId)
            result.putBoolean("success", true)
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("NOTIFICATION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getInitialNotification(promise: Promise) {
        try {
            if (pendingIntentData != null) {
                val data = pendingIntentData
                pendingIntentData = null
                promise.resolve(data)
                return
            }

            val activity = reactContext.currentActivity
            val intent: Intent? = activity?.intent
            val extras: Bundle? = intent?.extras

            if (extras != null && (extras.getBoolean("from_gdk_notification", false) || extras.containsKey("screen"))) {
                val data = Arguments.createMap()
                for (key in extras.keySet()) {
                    val value = extras.get(key)
                    when (value) {
                        is String -> data.putString(key, value)
                        is Int -> data.putInt(key, value)
                        is Boolean -> data.putBoolean(key, value)
                        is Double -> data.putDouble(key, value)
                        is Long -> data.putDouble(key, value.toDouble())
                        null -> {}
                        else -> data.putString(key, value.toString())
                    }
                }

                intent.removeExtra("from_gdk_notification")
                intent.removeExtra("screen")

                promise.resolve(data)
            } else {
                promise.resolve(null)
            }
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun checkPermission(promise: Promise) {
        try {
            val enabled = NotificationManagerCompat.from(reactContext).areNotificationsEnabled()
            promise.resolve(enabled)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    /**
     * Check if app is whitelisted from Android battery optimizations
     */
    @ReactMethod
    fun isIgnoringBatteryOptimizations(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val powerManager = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager
                val packageName = reactContext.packageName
                val isIgnoring = powerManager.isIgnoringBatteryOptimizations(packageName)
                promise.resolve(isIgnoring)
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    /**
     * Prompt user to disable aggressive battery optimization for uninterrupted alerts
     */
    @ReactMethod
    fun requestIgnoreBatteryOptimizations(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val packageName = reactContext.packageName
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                reactContext.startActivity(intent)
                promise.resolve(true)
            } else {
                promise.resolve(false)
            }
        } catch (e: Exception) {
            // Fallback to generic battery optimization settings
            try {
                val fallbackIntent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                reactContext.startActivity(fallbackIntent)
                promise.resolve(true)
            } catch (fallbackError: Exception) {
                promise.reject("BATTERY_OPTI_ERROR", fallbackError.message)
            }
        }
    }

    /**
     * Launch manufacturer-specific background manager/autostart activity
     * for Xiaomi (MIUI/HyperOS), Oppo/Realme (ColorOS), Vivo (Funtouch), and Samsung.
     */
    @ReactMethod
    fun openOEMAutostartSettings(promise: Promise) {
        val manufacturer = Build.MANUFACTURER.lowercase()
        val packageName = reactContext.packageName
        var launched = false

        val oemIntents = when {
            manufacturer.contains("xiaomi") || manufacturer.contains("redmi") || manufacturer.contains("poco") -> listOf(
                Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
                Intent().setComponent(ComponentName("com.miui.securitycenter", "com.miui.powercenter.PowerSettings"))
            )
            manufacturer.contains("oppo") || manufacturer.contains("realme") -> listOf(
                Intent().setComponent(ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity")),
                Intent().setComponent(ComponentName("com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity")),
                Intent().setComponent(ComponentName("com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"))
            )
            manufacturer.contains("vivo") || manufacturer.contains("iqoo") -> listOf(
                Intent().setComponent(ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity")),
                Intent().setComponent(ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity")),
                Intent().setComponent(ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"))
            )
            manufacturer.contains("samsung") -> listOf(
                Intent().setComponent(ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity")),
                Intent().setComponent(ComponentName("com.samsung.android.sm", "com.samsung.android.sm.ui.battery.BatteryActivity"))
            )
            else -> emptyList()
        }

        for (intent in oemIntents) {
            try {
                intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK
                if (reactContext.packageManager.resolveActivity(intent, 0) != null) {
                    reactContext.startActivity(intent)
                    launched = true
                    break
                }
            } catch (e: Exception) {
                // Try next
            }
        }

        if (!launched) {
            // General Application Details fallback
            try {
                val appDetailsIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:$packageName")
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                reactContext.startActivity(appDetailsIntent)
                launched = true
            } catch (e: Exception) {
                promise.reject("OEM_LAUNCH_FAILED", e.message)
                return
            }
        }

        val result = Arguments.createMap()
        result.putBoolean("success", launched)
        result.putString("manufacturer", manufacturer)
        promise.resolve(result)
    }

    @ReactMethod
    fun getDeviceManufacturer(promise: Promise) {
        val result = Arguments.createMap()
        result.putString("manufacturer", Build.MANUFACTURER)
        result.putString("model", Build.MODEL)
        result.putInt("sdkInt", Build.VERSION.SDK_INT)
        promise.resolve(result)
    }

    @ReactMethod
    fun cancelNotification(id: Int, promise: Promise) {
        try {
            val notificationManager = NotificationManagerCompat.from(reactContext)
            notificationManager.cancel(id)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CANCEL_ERROR", e.message)
        }
    }

    @ReactMethod
    fun cancelAllNotifications(promise: Promise) {
        try {
            val notificationManager = NotificationManagerCompat.from(reactContext)
            notificationManager.cancelAll()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CANCEL_ALL_ERROR", e.message)
        }
    }
}
