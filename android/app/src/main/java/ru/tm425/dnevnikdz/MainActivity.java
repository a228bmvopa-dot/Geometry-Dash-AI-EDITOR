package ru.tm425.dnevnikdz;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    public static final String EXTRA_INITIAL_TAB = "initial_tab";
    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int NOTIFICATION_PERMISSION_REQUEST_CODE = 1002;
    private static final int LOCATION_PERMISSION_REQUEST_CODE = 1003;
    private static final String PREFS_ALARMS = "dnevnikdz_alarm_prefs";
    private static final String KEY_ALARM_IDS = "scheduled_alarm_ids";
    private static final String APP_ORIGIN = "https://appassets.androidplatform.net";

    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        createNotificationChannel();

        int nightModeFlags = getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
        boolean isSystemDark = nightModeFlags == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        int initialBg = Color.parseColor(isSystemDark ? "#000000" : "#F8FAFC");

        Window window = getWindow();
        window.setStatusBarColor(Color.parseColor("#1D4ED8"));
        window.setNavigationBarColor(initialBg);

        webView = new WebView(this);
        webView.setBackgroundColor(initialBg);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                WebResourceResponse response = assetLoader.shouldInterceptRequest(url);
                if (response == null
                        && "appassets.androidplatform.net".equals(url.getHost())
                        && url.getPath() != null
                        && !url.getPath().startsWith("/api/")
                        && !url.getPath().contains(".")) {
                    return assetLoader.shouldInterceptRequest(Uri.parse(APP_ORIGIN + "/index.html"));
                }
                return response;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost();
                if ("appassets.androidplatform.net".equals(host)) {
                    return false;
                }
                try {
                    Intent external = new Intent(Intent.ACTION_VIEW, url);
                    startActivity(external);
                    return true;
                } catch (Exception ignored) {
                    return false;
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                try {
                    Intent intent = fileChooserParams.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE);
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(
                    String origin,
                    GeolocationPermissions.Callback callback
            ) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    requestPermissions(
                            new String[] {
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION
                            },
                            LOCATION_PERMISSION_REQUEST_CODE
                    );
                }
            }
        });

        String initialTab = getIntent() != null ? getIntent().getStringExtra(EXTRA_INITIAL_TAB) : null;
        if (savedInstanceState != null && (initialTab == null || initialTab.isEmpty())) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(buildStartUrl(initialTab));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && webView != null) {
            String tab = intent.getStringExtra(EXTRA_INITIAL_TAB);
            if (tab != null && !tab.isEmpty()) {
                webView.loadUrl(buildStartUrl(tab));
            }
        }
    }

    private String buildStartUrl(String initialTab) {
        if (initialTab != null && !initialTab.isEmpty()) {
            return APP_ORIGIN + "/index.html?tab=" + Uri.encode(initialTab);
        }
        return APP_ORIGIN + "/index.html";
    }

    private void createNotificationChannel() {
        LessonAlarmReceiver.ensureNotificationChannel(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                // Remove legacy pre-lesson channel if present
                manager.deleteNotificationChannel("lesson_reminders");
            }
        }
    }

    private boolean canPostNotifications() {
        return LessonAlarmReceiver.canPost(this);
    }

    private void notifyWebPermissionChanged() {
        if (webView == null) return;
        runOnUiThread(() -> webView.evaluateJavascript(
                "window.dispatchEvent(new Event('android-notification-permission'));",
                null
        ));
    }

    public class AndroidBridge {

        @JavascriptInterface
        public void syncWidgetData(String currentLessonJson, String pendingTasksJson) {
            WidgetDataStore.saveWidgetData(getApplicationContext(), currentLessonJson, pendingTasksJson);
            CurrentLessonWidgetProvider.updateAllWidgets(getApplicationContext());
            PendingTasksWidgetProvider.updateAllWidgets(getApplicationContext());
        }

        @JavascriptInterface
        public boolean pinWidget(String widgetType) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                return false;
            }
            AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(getApplicationContext());
            if (appWidgetManager == null || !appWidgetManager.isRequestPinAppWidgetSupported()) {
                return false;
            }
            Class<?> providerClass = "pending_tasks".equals(widgetType)
                    ? PendingTasksWidgetProvider.class
                    : CurrentLessonWidgetProvider.class;
            ComponentName provider = new ComponentName(getApplicationContext(), providerClass);
            return appWidgetManager.requestPinAppWidget(provider, null, null);
        }

        @JavascriptInterface
        public void showLessonNotification(String title, String body, int notificationId) {
            LessonAlarmReceiver.postRichNotification(
                    MainActivity.this,
                    title,
                    body,
                    title,
                    body,
                    notificationId
            );
        }

        @JavascriptInterface
        public void showRichLessonNotification(
                String overlayTitle,
                String overlayBody,
                String expandedTitle,
                String expandedBody,
                int notificationId
        ) {
            LessonAlarmReceiver.postRichNotification(
                    MainActivity.this,
                    overlayTitle,
                    overlayBody,
                    expandedTitle,
                    expandedBody,
                    notificationId
            );
        }

        @JavascriptInterface
        public void scheduleLessonAlarms(String alarmsJson) {
            Context ctx = getApplicationContext();
            AlarmManager alarmManager = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (alarmManager == null) return;

            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE);
            String prevIdsRaw = prefs.getString(KEY_ALARM_IDS, "");
            if (prevIdsRaw != null && !prevIdsRaw.isEmpty()) {
                for (String idStr : prevIdsRaw.split(",")) {
                    try {
                        int oldId = Integer.parseInt(idStr.trim());
                        Intent cancelIntent = new Intent(ctx, LessonAlarmReceiver.class);
                        PendingIntent existingPi = PendingIntent.getBroadcast(
                                ctx,
                                oldId,
                                cancelIntent,
                                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
                        );
                        if (existingPi != null) {
                            alarmManager.cancel(existingPi);
                            existingPi.cancel();
                        }
                    } catch (Exception ignored) {
                        // ignore invalid id
                    }
                }
            }

            StringBuilder newIds = new StringBuilder();
            try {
                JSONArray arr = new JSONArray(alarmsJson != null ? alarmsJson : "[]");
                long nowMs = System.currentTimeMillis();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject obj = arr.optJSONObject(i);
                    if (obj == null) continue;
                    long triggerAtMs = obj.optLong("triggerAtMs", 0L);
                    if (triggerAtMs <= nowMs) continue;

                    int alarmId = obj.optInt("id", 5000 + i);
                    Intent alarmIntent = new Intent(ctx, LessonAlarmReceiver.class);
                    alarmIntent.putExtra(LessonAlarmReceiver.EXTRA_NOTIFICATION_ID, alarmId);
                    alarmIntent.putExtra(LessonAlarmReceiver.EXTRA_OVERLAY_TITLE, obj.optString("overlayTitle", ""));
                    alarmIntent.putExtra(LessonAlarmReceiver.EXTRA_OVERLAY_BODY, obj.optString("overlayBody", ""));
                    alarmIntent.putExtra(LessonAlarmReceiver.EXTRA_EXPANDED_TITLE, obj.optString("fullTitle", ""));
                    alarmIntent.putExtra(LessonAlarmReceiver.EXTRA_EXPANDED_BODY, obj.optString("fullBody", ""));

                    PendingIntent pi = PendingIntent.getBroadcast(
                            ctx,
                            alarmId,
                            alarmIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                    );

                    boolean scheduledExact = false;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        if (alarmManager.canScheduleExactAlarms()) {
                            alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                            scheduledExact = true;
                        }
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                        scheduledExact = true;
                    }
                    if (!scheduledExact) {
                        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                    }

                    if (newIds.length() > 0) newIds.append(",");
                    newIds.append(alarmId);
                }
            } catch (Exception ignored) {
                // ignore malformed payload
            }

            prefs.edit().putString(KEY_ALARM_IDS, newIds.toString()).apply();
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !canPostNotifications()) {
                runOnUiThread(() -> requestPermissions(
                        new String[] { Manifest.permission.POST_NOTIFICATIONS },
                        NOTIFICATION_PERMISSION_REQUEST_CODE
                ));
            }
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            return canPostNotifications();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST_CODE && filePathCallback != null) {
            Uri[] results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        notifyWebPermissionChanged();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST_CODE) {
            notifyWebPermissionChanged();
        } else if (requestCode == LOCATION_PERMISSION_REQUEST_CODE && pendingGeoCallback != null) {
            boolean granted = false;
            for (int r : grantResults) {
                if (r == PackageManager.PERMISSION_GRANTED) {
                    granted = true;
                    break;
                }
            }
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
