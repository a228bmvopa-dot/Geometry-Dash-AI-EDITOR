package ru.tm425.dnevnikdz;

import android.content.Context;
import android.content.SharedPreferences;

public final class WidgetDataStore {
    private static final String PREFS_NAME = "dnevnik_dz_widget_store";
    private static final String KEY_CURRENT_LESSON = "current_lesson_json";
    private static final String KEY_PENDING_TASKS = "pending_tasks_json";

    private WidgetDataStore() {
    }

    public static void saveWidgetData(Context context, String currentLessonJson, String pendingTasksJson) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();
        if (currentLessonJson != null && !currentLessonJson.isEmpty()) {
            editor.putString(KEY_CURRENT_LESSON, currentLessonJson);
        }
        if (pendingTasksJson != null && !pendingTasksJson.isEmpty()) {
            editor.putString(KEY_PENDING_TASKS, pendingTasksJson);
        }
        editor.apply();
    }

    public static String loadCurrentLessonJson(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getString(KEY_CURRENT_LESSON, "");
    }

    public static String loadPendingTasksJson(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getString(KEY_PENDING_TASKS, "");
    }
}
