<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'cloudflare_realtime' => [
        'app_id' => env('CLOUDFLARE_REALTIME_APP_ID'),
        'app_secret' => env('CLOUDFLARE_REALTIME_APP_SECRET'),
        'base_url' => env('CLOUDFLARE_REALTIME_BASE_URL', 'https://rtc.live.cloudflare.com/v1'),
        'turn_key_id' => env('CLOUDFLARE_TURN_KEY_ID'),
        'turn_api_token' => env('CLOUDFLARE_TURN_API_TOKEN'),
    ],

];
