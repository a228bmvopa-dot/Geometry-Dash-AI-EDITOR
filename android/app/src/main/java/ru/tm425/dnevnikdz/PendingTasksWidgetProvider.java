package ru.tm425.dnevnikdz;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.text.TextUtils;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

public class PendingTasksWidgetProvider extends AppWidgetProvider {

    private static final int[] LINE_IDS = new int[] {
            R.id.widget_task_line_1,
            R.id.widget_task_line_2,
            R.id.widget_task_line_3,
            R.id.widget_task_line_4
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PendingTasksWidgetProvider.class));
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pending_tasks);

        String rawJson = WidgetDataStore.loadPendingTasksJson(context);
        String countText = "0 раб.";
        String summaryText = "ДЗ, долги и дела";
        String[] lines = new String[] {
                "Откройте Дневник ДЗ для обновления списка",
                "",
                "",
                ""
        };

        if (!TextUtils.isEmpty(rawJson)) {
            try {
                JSONObject obj = new JSONObject(rawJson);
                int remainingWorks = obj.optInt("totalRemainingWorks", 0);
                int hwCount = obj.optInt("homeworkCount", 0);
                int debtCount = obj.optInt("debtCount", 0);
                int activityCount = obj.optInt("activityCount", 0);
                String updated = obj.optString("updatedAtLabel", "");

                countText = remainingWorks + " раб.";
                summaryText = "ДЗ: " + hwCount + " · Долги: " + debtCount + " · Дела: " + activityCount
                        + (updated.isEmpty() ? "" : (" · " + updated));

                JSONArray arr = obj.optJSONArray("items");
                if (arr != null && arr.length() > 0) {
                    for (int i = 0; i < LINE_IDS.length; i++) {
                        if (i < arr.length()) {
                            JSONObject item = arr.getJSONObject(i);
                            String tag = item.optString("categoryLabel", "ДЗ");
                            String subject = item.optString("subject", "");
                            String desc = item.optString("description", "");
                            String prog = item.optString("progressLabel", "");
                            String due = item.optString("dueLabel", "");
                            lines[i] = "[" + tag + "] " + subject + ": " + desc
                                    + (prog.isEmpty() ? "" : (" (" + prog + ")"))
                                    + (due.isEmpty() ? "" : (" · " + due));
                        } else {
                            lines[i] = "";
                        }
                    }
                } else {
                    lines[0] = "Все задания, долги и дела выполнены";
                    lines[1] = "";
                    lines[2] = "";
                    lines[3] = "";
                }
            } catch (Exception ignored) {
                // Keep defaults on parse failure
            }
        }

        views.setTextViewText(R.id.widget_tasks_count, countText);
        views.setTextViewText(R.id.widget_tasks_summary, summaryText);

        for (int i = 0; i < LINE_IDS.length; i++) {
            if (!TextUtils.isEmpty(lines[i])) {
                views.setViewVisibility(LINE_IDS[i], View.VISIBLE);
                views.setTextViewText(LINE_IDS[i], lines[i]);
            } else {
                views.setViewVisibility(LINE_IDS[i], View.GONE);
            }
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.putExtra(MainActivity.EXTRA_INITIAL_TAB, "homework");
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                102,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_tasks_root, pendingIntent);

        manager.updateAppWidget(appWidgetId, views);
    }
}
