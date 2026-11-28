import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { SHADOWBAN_AFTER_FLAGGED_RUNS, shouldShadowban, visibleToViewer } from "./shadowban";

describe("shadowban", () => {
  it("bans only after enough flagged runs", () => {
    expect(shouldShadowban(SHADOWBAN_AFTER_FLAGGED_RUNS - 1)).toBe(false);
    expect(shouldShadowban(SHADOWBAN_AFTER_FLAGGED_RUNS)).toBe(true);
  });

  it("hides flagged runs and banned players except from themselves", () => {
    const dialect = new PgDialect();
    const anonymous = dialect.sqlToQuery(visibleToViewer(null));
    expect(anonymous.sql).toBe("(NOT r.flagged AND NOT u.shadowbanned)");
    expect(anonymous.params).toEqual([]);

    const viewer = dialect.sqlToQuery(visibleToViewer("user-1"));
    expect(viewer.sql).toBe("((NOT r.flagged AND NOT u.shadowbanned) OR r.user_id = $1)");
    expect(viewer.params).toEqual(["user-1"]);
  });
});
