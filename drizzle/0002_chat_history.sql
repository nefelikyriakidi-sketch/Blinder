CREATE TABLE room_archives (
    code TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    outing TEXT NOT NULL,
    creator TEXT NOT NULL,
    people TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    winners TEXT NOT NULL,
    activity TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE room_archive_members (
    code TEXT NOT NULL REFERENCES room_archives(code) ON DELETE CASCADE,
    account_id TEXT NOT NULL,
    PRIMARY KEY (code, account_id)
);
--> statement-breakpoint
CREATE INDEX room_archives_by_member ON room_archive_members (account_id, code);
--> statement-breakpoint
CREATE TABLE room_archive_messages (
    code TEXT NOT NULL REFERENCES room_archives(code) ON DELETE CASCADE,
    id INTEGER NOT NULL,
    sender TEXT NOT NULL,
    text TEXT NOT NULL,
    time INTEGER NOT NULL,
    PRIMARY KEY (code, id)
);
--> statement-breakpoint
CREATE TABLE notification_reads (
    account_id TEXT PRIMARY KEY NOT NULL,
    seen_at INTEGER NOT NULL
);
