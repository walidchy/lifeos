<?php

namespace App\Jobs;

use App\Models\User;
use App\Notifications\WorkspaceReminder;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Notification;

class SendReminderEmail implements ShouldQueue, ShouldBeEncrypted
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public string $noticeId) {}

    public function handle(): void
    {
        if (! config('lifeos.mail_enabled')) {
            return;
        }
        $notice = \Illuminate\Notifications\DatabaseNotification::query()
            ->where('notifiable_type', (new User)->getMorphClass())->find($this->noticeId);
        $user = $notice?->notifiable;
        if ($user?->preference?->email_notifications) {
            try {
                Notification::sendNow($user, new WorkspaceReminder($notice->data), ['mail']);
            } catch (\Throwable) {
                throw new \RuntimeException('LifeOS reminder email delivery failed.');
            }
        }
    }
}
