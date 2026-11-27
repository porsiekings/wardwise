import { describe, expect, it } from "vitest";
import { WAEC, bandFor, nextClass, ordinal, suggestRecommendation, suggestTeacherComment } from "./grading";

describe("WAEC grades", () => {
  it("puts each total in the right band, edges included", () => {
    expect(bandFor(WAEC, 100)?.grade).toBe("A1");
    expect(bandFor(WAEC, 75)?.grade).toBe("A1");
    expect(bandFor(WAEC, 74.5)?.grade).toBe("B2");
    expect(bandFor(WAEC, 50)?.remark).toBe("Credit");
    expect(bandFor(WAEC, 40)?.grade).toBe("E8");
    expect(bandFor(WAEC, 39.5)?.grade).toBe("F9");
    expect(bandFor(WAEC, 0)?.remark).toBe("Fail");
  });
});

describe("positions", () => {
  it("are written the way Nigerian report cards write them", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th",
    ]);
  });
});

describe("suggested comments and recommendations", () => {
  it("follow the average", () => {
    expect(suggestTeacherComment(80)).toBe("An excellent result. Keep it up.");
    expect(suggestTeacherComment(42)).toBe("A fair result. More hard work is needed.");
    expect(suggestTeacherComment(null)).toBe("");
  });

  it("name the subjects that need help during the year", () => {
    expect(suggestRecommendation({ average: 58, weakSubjects: ["Mathematics", "Basic Science"], term: 1, level: "jss1", arm: "A" })).toBe(
      "Needs extra help in Mathematics and Basic Science.",
    );
    expect(suggestRecommendation({ average: 72, weakSubjects: [], term: 2, level: "jss1", arm: "A" })).toBe("Keep up the good work.");
  });

  it("promote or advise repeating in third term", () => {
    expect(suggestRecommendation({ average: 61, weakSubjects: [], term: 3, level: "jss1", arm: "A" })).toBe("Promoted to JSS 2A.");
    expect(suggestRecommendation({ average: 35, weakSubjects: ["Mathematics"], term: 3, level: "jss2", arm: "B" })).toBe(
      "Advised to repeat the class. Needs extra help in Mathematics.",
    );
    expect(suggestRecommendation({ average: 70, weakSubjects: [], term: 3, level: "ss3", arm: "A" })).toBe("Completed SS 3.");
    expect(nextClass("jss3", "Gold")).toBe("SS 1 Gold");
  });
});
