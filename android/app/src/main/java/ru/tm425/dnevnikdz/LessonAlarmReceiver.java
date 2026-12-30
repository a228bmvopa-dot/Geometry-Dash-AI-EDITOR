package ru.tm425.dnevnikdz;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

public class LessonAlarmReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "lesson_start_alerts";
    public static final String EXTRA_OVERLAY_TITLE = "overlay_title";
    public static final String EXTRA_OVERLAY_BODY = "overlay_body";
    public static final String EXTRA_EXPANDED_TITLE = "expanded_title";
    public static final String EXTRA_EXPANDED_BODY = "expanded_body";
    public static final String EXTRA_NOTIFICATION_ID = "notification_id";

    public static void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Начало пары",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Уведомления о начале новой пары с номером, предметом, корпусом и кабинетом");
            channel.enableVibration(true);
            channel.setShowBadge(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    public static boolean canPost(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public static void postRichNotification(
            Context context,
            String overlayTitle,
            String overlayBody,
            String expandedTitle,
            String expandedBody,
            int notificationId
    ) {
        if (!canPost(context)) return;

        ensureNotificationChannel(context);
        NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.putExtra(MainActivity.EXTRA_INITIAL_TAB, "today");
        openIntent.setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                notificationId,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String safeOverlayTitle = overlayTitle != null ? overlayTitle : "Начало пары";
        String safeOverlayBody = overlayBody != null ? overlayBody : "";
        String safeExpandedTitle = expandedTitle != null && !expandedTitle.isEmpty()
                ? expandedTitle
                : safeOverlayTitle;
        String safeExpandedBody = expandedBody != null && !expandedBody.isEmpty()
                ? expandedBody
                : safeOverlayBody;

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(context, CHANNEL_ID)
                : new Notification.Builder(context);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            builder.setPriority(Notification.PRIORITY_HIGH);
        }

        Notification notification = builder
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(safeOverlayTitle)
                .setContentText(safeOverlayBody)
                .setStyle(new Notification.BigTextStyle()
                        .setBigContentTitle(safeExpandedTitle)
                        .bigText(safeExpandedBody))
                .setCategory(Notification.CATEGORY_EVENT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setDefaults(Notification.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build();

        manager.notify(notificationId, notification);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String overlayTitle = intent.getStringExtra(EXTRA_OVERLAY_TITLE);
        String overlayBody = intent.getStringExtra(EXTRA_OVERLAY_BODY);
        String expandedTitle = intent.getStringExtra(EXTRA_EXPANDED_TITLE);
        String expandedBody = intent.getStringExtra(EXTRA_EXPANDED_BODY);
        int notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, 5001);

        postRichNotification(
                context,
                overlayTitle,
                overlayBody,
                expandedTitle,
                expandedBody,
                notificationId
        );
    }
}
