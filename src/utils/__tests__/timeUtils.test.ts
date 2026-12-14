import { timeAgo, formatDate, calculateDateDifference, shortRelativeTime } from "../timeUtils";

describe("Date Utility Functions", () => {
  beforeEach(() => {
    // Mock navigator.language
    vi.stubGlobal("navigator", { language: "en-US" });
  });

  describe("timeAgo", () => {
    const timeAgoCases: [number, string][] = [
      // [ms ago, expected output]
      [0, "지금"], // now
      [60 * 1000, "1분 전"], // 1 minute ago
      [2 * 60 * 60 * 1000, "2시간 전"], // 2 hours ago
      [2 * 24 * 60 * 60 * 1000, "그저께"], // 2 days ago
      [367 * 24 * 60 * 60 * 1000, "367일 전"], // 367 days ago
    ];

    timeAgoCases.forEach(([msAgo, expected]) => {
      it(`should return "${expected}"`, () => {
        const date = new Date(Date.now() - msAgo);
        expect(timeAgo(date)).toBe(expected);
      });
    });
  });

  describe("formatDate", () => {
    it('should return "today" for today\'s date', () => {
      const today = new Date();
      expect(formatDate(today)).toMatch(/^오늘 (오전|오후) \d{2}:\d{2}$/);
    });

    it('should return "yesterday" for yesterday\'s date', () => {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      expect(formatDate(yesterday)).toMatch(/^어제 (오전|오후) \d{2}:\d{2}$/);
    });
    it("should return full date for older dates", () => {
      const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
      const result = formatDate(oldDate);
      expect(result).toMatch(/^\d{4}\. \d{2}\. \d{2}\.$/);
    });
  });

  describe("calculateDateDifference", () => {
    it('should return "now" or "in X minutes/hours" for a date within the same day', () => {
      const in10Min = new Date(Date.now() + 10 * 60 * 1000);
      const result = calculateDateDifference(in10Min);
      expect(result).toMatch(/\d+(분|시간) 후/);
    });

    it('should return "tomorrow" for a deadline on the next calendar day', () => {
      const now = new Date();
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 1, 0, 0); // 1AM tomorrow
      const result = calculateDateDifference(tomorrow);
      expect(result).toBe("내일");
    });

    it('should return "Saturday (in 2 days)" for deadline 2 days ahead on calendar but under 48h', () => {
      const now = new Date("2025-05-22T21:00:00"); // Thu 9PM
      const saturdayMorning = new Date("2025-05-24T11:53:00"); // Sat 11:53AM
      vi.setSystemTime(now);
      const result = calculateDateDifference(saturdayMorning);
      expect(result).toMatch(/^토요일 \(모레\)$/);
    });

    it('should return "Friday (in 2 days)" for exactly 48h from now but different day', () => {
      const now = new Date("2025-05-22T10:00:00"); // Thu 10AM
      const future = new Date("2025-05-24T10:00:00"); // Sat 10AM
      vi.setSystemTime(now);
      const result = calculateDateDifference(future);
      expect(result).toMatch(/^토요일 \(모레\)$/);
    });

    it('should return "Not completed on time" for past date', () => {
      const pastDate = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const result = calculateDateDifference(pastDate);
      expect(result).toMatch(/^기한 지남/);
    });

    it('should return correct "X days ago" even when time of day is late', () => {
      const now = new Date("2025-05-22T21:06:00"); // 9:06 PM
      const deadline = new Date("2025-05-15T23:56:00"); // May 15, 11:56 PM
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("기한 지남 (7일 전)");
    });

    it('should return day of week and "in X days" for future date in 5 days', () => {
      const fiveDaysLater = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const result = calculateDateDifference(fiveDaysLater);
      expect(result).toMatch(/^.요일 \(5일 후\)$/);
    });

    it('should return "in X days" for a date more than a week in the future', () => {
      const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      const result = calculateDateDifference(future);
      expect(result).toBe("10일 후");
    });

    // AM/PM BUG AND CALENDAR DAY COUNTING
    it("should correctly count calendar days: Thursday to Saturday = 2 days", () => {
      const now = new Date("2025-05-22T22:18:00"); // Thu 10:18 PM
      const deadline = new Date("2025-05-24T23:58:00"); // Sat 11:58 PM
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("토요일 (모레)");
    });

    it("should correctly count calendar days: Thursday to Saturday AM = 2 days", () => {
      const now = new Date("2025-05-22T22:18:00"); // Thu 10:18 PM
      const deadline = new Date("2025-05-24T11:58:00"); // Sat 11:58 AM
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("토요일 (모레)");
    });

    it("should correctly count calendar days: Thursday to Friday = 1 day (tomorrow)", () => {
      const now = new Date("2025-05-22T22:18:00"); // Thu 10:18 PM
      const deadline = new Date("2025-05-23T11:58:00"); // Fri 11:58 AM
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("내일");
    });

    it("should handle edge case: very late night to early morning next day", () => {
      const now = new Date("2025-05-22T23:59:00"); // Thu 11:59 PM
      const deadline = new Date("2025-05-23T00:01:00"); // Fri 12:01 AM
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("내일");
    });

    it("should handle Monday to Wednesday = 2 days", () => {
      const now = new Date("2025-05-19T14:00:00"); // Mon 2 PM
      const deadline = new Date("2025-05-21T09:00:00"); // Wed 9 AM
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("수요일 (모레)");
    });

    it("should handle same day deadlines with hours/minutes", () => {
      const now = new Date("2025-05-22T10:00:00"); // Thu 10 AM
      const deadline = new Date("2025-05-22T15:30:00"); // Thu 3:30 PM (same day)
      vi.setSystemTime(now);

      const result = calculateDateDifference(deadline);
      expect(result).toBe("5시간 후");
    });
  });
});

describe("ignores navigator.language (always ko-KR)", () => {
  beforeEach(() => {
    // Mock navigator.language
    vi.stubGlobal("navigator", { language: "pl-PL" });
  });

  describe("timeAgo", () => {
    it('should return "지금" for recent dates', () => {
      const now = new Date();
      expect(timeAgo(now)).toBe("지금");
    });
  });

  describe("formatDate", () => {
    it('should return "오늘" for today\'s date', () => {
      const today = new Date();
      expect(formatDate(today)).toMatch(/^오늘 (오전|오후) \d{2}:\d{2}$/);
    });

    it('should return "어제" for yesterday\'s date', () => {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      expect(formatDate(yesterday)).toMatch(/^어제 (오전|오후) \d{2}:\d{2}$/);
    });
  });
});

describe("shortRelativeTime", () => {
  const now = new Date();

  beforeEach(() => {
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const cases: [number, string][] = [
    // [ms ago, expected output]
    [0, "1분"], // 0 seconds
    [32 * 1000, "1분"], // 32 seconds
    [4 * 60 * 1000, "4분"], // 4 minutes
    [59 * 60 * 1000, "59분"], // 59 minutes
    [60 * 60 * 1000, "1시간"], // 1 hour
    [12 * 60 * 60 * 1000, "12시간"], // 12 hours
    [23.98 * 60 * 60 * 1000, "23시간"], // 23h 59m
    [24 * 60 * 60 * 1000, "1일"], // 1 day
    [7 * 24 * 60 * 60 * 1000, "7일"], // 1 week
    [30 * 24 * 60 * 60 * 1000, "30일"], // 30 days
    [32 * 24 * 60 * 60 * 1000, "1개월"], // 32 days
    [60 * 24 * 60 * 60 * 1000, "2개월"], // 2 months
    [365 * 24 * 60 * 60 * 1000, "12개월"], // 1 year
    [730 * 24 * 60 * 60 * 1000, "24개월"], // 2 years
  ];

  cases.forEach(([msAgo, expected]) => {
    const date = new Date(now.getTime() - msAgo);
    const readableTime = timeAgo(date);
    it(`should return "${expected}" for ${readableTime} (${msAgo}ms ago)`, () => {
      const date = new Date(now.getTime() - msAgo);
      expect(shortRelativeTime(date)).toBe(expected);
    });
  });
});
