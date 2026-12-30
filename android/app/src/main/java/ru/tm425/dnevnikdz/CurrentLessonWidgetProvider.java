package ru.tm425.dnevnikdz;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.text.TextUtils;
import android.widget.RemoteViews;

import org.json.JSONObject;

public class CurrentLessonWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, CurrentLessonWidgetProvider.class));
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_current_lesson);

        String rawJson = WidgetDataStore.loadCurrentLessonJson(context);
        String statusLabel = "Текущий урок";
        String meta = "ТМ 425";
        String headline = "Откройте Дневник ДЗ";
        String timeAndRoom = "Нажмите для синхронизации пар";
        String subline = "Перейти к расписанию на день";

        if (!TextUtils.isEmpty(rawJson)) {
            try {
                JSONObject obj = new JSONObject(rawJson);
                statusLabel = obj.optString("statusLabel", statusLabel);
                String group = obj.optString("groupName", "ТМ 425");
                String updated = obj.optString("updatedAtLabel", "");
                meta = updated.isEmpty() ? group : (group + " · " + updated);
                headline = obj.optString("headline", headline);

                String timeRange = obj.optString("timeRange", "");
                String roomLabel = obj.optString("roomLabel", "");
                String countdown = obj.optString("countdownText", "");

                StringBuilder tr = new StringBuilder();
                if (!timeRange.isEmpty()) tr.append(timeRange);
                if (!roomLabel.isEmpty()) {
                    if (tr.length() > 0) tr.append(" · ");
                    tr.append(roomLabel);
                }
                if (!countdown.isEmpty()) {
                    if (tr.length() > 0) tr.append("\n");
                    tr.append(countdown);
                }
                if (tr.length() > 0) {
                    timeAndRoom = tr.toString();
                }

                String nextSub = obj.optString("subline", "");
                if (!nextSub.isEmpty()) {
                    subline = nextSub;
                }
            } catch (Exception ignored) {
                // Keep defaults on malformed JSON
            }
        }

        views.setTextViewText(R.id.widget_lesson_status, statusLabel);
        views.setTextViewText(R.id.widget_lesson_meta, meta);
        views.setTextViewText(R.id.widget_lesson_headline, headline);
        views.setTextViewText(R.id.widget_lesson_time_room, timeAndRoom);
        views.setTextViewText(R.id.widget_lesson_subline, subline);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.putExtra(MainActivity.EXTRA_INITIAL_TAB, "today");
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                101,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_lesson_root, pendingIntent);

        manager.updateAppWidget(appWidgetId, views);
    }
}
