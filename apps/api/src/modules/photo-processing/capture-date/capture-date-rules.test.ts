import { describe, expect, it } from "vitest";
import {
  isPlausibleCaptureDate,
  kolkataDate,
  parseExifDateTime,
  pickCaptureDate,
  tomorrowInKolkata,
} from "./capture-date-rules.js";

const BLANK = "    :  :  " + " " + "  :  :  ";

describe("parseExifDateTime", () => {
  it.each([
    ["2026:08:24 12:55:08", "2026-08-24"],
    ["2028:02:29 00:00:00", "2028-02-29"],
    ["2000:02:29 10:00:00", "2000-02-29"],
    ["1990:01:01 23:59:59", "1990-01-01"],
  ])("accepts %s", (text, expected) => {
    expect(parseExifDateTime(text)).toBe(expected);
  });

  it.each([
    "",
    "2026-08-24 12:55:08",
    "2026:08:24T12:55:08",
    "2026:08:24 12:55",
    "2026:8:24 12:55:08",
    "2026:08:24 12:55:08 ",
    " 2026:08:24 12:55:08",
    "2026:08:24  12:55:08",
    "2026:08:24 12:55:08\n",
    "abcd:08:24 12:55:08",
    "2026:13:01 10:00:00",
    "2026:00:10 10:00:00",
    "2026:02:30 10:00:00",
    "2027:02:29 10:00:00",
    "1900:02:29 10:00:00",
    "2026:04:31 10:00:00",
    "2026:08:00 10:00:00",
    "2026:08:24 24:00:00",
    "2026:08:24 25:00:00",
    "2026:08:24 12:60:00",
    "2026:08:24 12:55:60",
    BLANK,
    "\uFF12\uFF10\uFF12\uFF16:08:24 12:55:08",
    "\u0662\u0660\u0662\u0666:08:24 12:55:08",
    "2026:08:24 12:55:08\u0000",
  ])("rejects %j", (text) => {
    expect(parseExifDateTime(text)).toBeNull();
  });
});

describe("tomorrowInKolkata", () => {
  it.each([
    ["2026-12-10T00:00:00Z", "2026-12-11"],
    ["2026-12-10T18:29:59Z", "2026-12-11"],
    ["2026-12-10T18:30:00Z", "2026-12-12"],
    ["2026-12-30T18:30:00Z", "2027-01-01"],
    ["2026-12-31T18:30:00Z", "2027-01-02"],
    ["2028-02-27T18:30:00Z", "2028-02-29"],
    ["2028-02-28T18:30:00Z", "2028-03-01"],
  ])("at %s tomorrow is %s", (instant, expected) => {
    expect(tomorrowInKolkata(new Date(instant))).toBe(expected);
  });

  it("agrees with Intl for Asia/Kolkata across many instants", () => {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const start = Date.UTC(2026, 0, 1);
    const step = (3 * 60 + 17) * 60 * 1000;
    for (let i = 0; i < 3000; i += 1) {
      const instant = new Date(start + i * step);
      const parts = formatter.formatToParts(instant);
      const get = (type: string) => parts.find((p) => p.type === type)?.value;
      const expected = `${get("year")}-${get("month")}-${get("day")}`;
      expect(kolkataDate(instant)).toBe(expected);
    }
  });

  it("throws a RangeError for an invalid clock", () => {
    expect(() => tomorrowInKolkata(new Date(Number.NaN))).toThrow(RangeError);
  });
});

describe("isPlausibleCaptureDate", () => {
  it.each([
    ["1989-12-31", false],
    ["1990-01-01", true],
    ["2026-12-10", true],
    ["2026-12-11", true],
    ["2026-12-12", false],
    ["0000-01-01", false],
    ["9999-12-31", false],
  ])("%s with tomorrow 2026-12-11 is %s", (date, expected) => {
    expect(isPlausibleCaptureDate(date, "2026-12-11")).toBe(expected);
  });
});

describe("pickCaptureDate", () => {
  const now = new Date("2026-12-10T10:00:00Z");

  it("prefers DateTimeOriginal when both are valid", () => {
    expect(pickCaptureDate("2026:08:24 12:00:00", "2026:08:25 12:00:00", now)).toBe("2026-08-24");
  });

  it("falls back to DateTimeDigitized when Original is missing", () => {
    expect(pickCaptureDate(null, "2026:08:25 12:00:00", now)).toBe("2026-08-25");
  });

  it("falls back when Original is malformed", () => {
    expect(pickCaptureDate("2026:13:99 12:00:00", "2026:08:25 12:00:00", now)).toBe("2026-08-25");
  });

  it("falls back when Original is before 1990", () => {
    expect(pickCaptureDate("1989:12:31 12:00:00", "2026:08:25 12:00:00", now)).toBe("2026-08-25");
  });

  it("falls back when Original is after tomorrow", () => {
    expect(pickCaptureDate("2026:12:12 12:00:00", "2026:08:25 12:00:00", now)).toBe("2026-08-25");
  });

  it("returns null when both candidates are unusable", () => {
    expect(pickCaptureDate("2026:12:12 12:00:00", "1980:01:01 12:00:00", now)).toBeNull();
  });

  it("returns null when both candidates are missing", () => {
    expect(pickCaptureDate(null, null, now)).toBeNull();
  });

  it("keeps a valid Original even when Digitized is malformed", () => {
    expect(pickCaptureDate("2026:08:24 12:00:00", "garbage", now)).toBe("2026-08-24");
  });

  it("rejects tomorrow plus one day just before midnight in Kolkata", () => {
    expect(pickCaptureDate("2026:12:12 09:00:00", null, new Date("2026-12-10T18:29:59Z"))).toBeNull();
  });

  it("accepts that date once it is tomorrow in Kolkata", () => {
    expect(pickCaptureDate("2026:12:12 09:00:00", null, new Date("2026-12-10T18:30:00Z"))).toBe("2026-12-12");
  });

  it.each([
    ["2026:08:24 23:59:59", "2026-08-24"],
    ["2026:08:24 00:00:00", "2026-08-24"],
  ])("keeps the calendar date as written for %s", (text, expected) => {
    expect(pickCaptureDate(text, null, now)).toBe(expected);
  });
});