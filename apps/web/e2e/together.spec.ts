import { expect, test, type Page } from "@playwright/test";

/** No login: opening the URL lands straight on the map. */
async function enter(page: Page) {
  await page.goto("/");
  await expect(page.getByLabel("장소 검색")).toBeVisible();
}

test("가계부 · 체크리스트 · 장소 메모가 두 기기에 같이 보인다", async ({ browser }) => {
  test.setTimeout(150_000);
  const stamp = Date.now().toString().slice(-5);
  const mk = () => browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const a = await (await mk()).newPage();
  const b = await (await mk()).newPage();
  await enter(a);
  await enter(b);

  // ledger: no payer / split, just amount + category + day
  await a.goto("/expenses");
  await a.getByRole("button", { name: "기록" }).click();
  await a.getByLabel("금액").fill("30000");
  await a.getByLabel("내용").fill(`KTX${stamp}`);
  await expect(a.getByRole("dialog").getByText("누가 냈어요?")).toHaveCount(0);
  await a.getByRole("button", { name: /30,000원 저장/ }).click();
  await expect(a.getByText(`KTX${stamp}`)).toBeVisible();
  await expect(a.getByRole("tab", { name: "정산" })).toHaveCount(0);

  await b.goto("/expenses");
  await expect(b.getByText(`KTX${stamp}`)).toBeVisible();

  // checklist: added on one phone, checked on the other
  await a.goto("/checklist");
  await a.getByLabel("항목 추가").fill(`우산${stamp}`);
  await a.getByLabel("항목 추가").press("Enter");
  await expect(a.getByRole("button", { name: `우산${stamp}` })).toBeVisible();
  await b.goto("/checklist");
  await b.getByRole("button", { name: `우산${stamp}` }).click();
  await a.reload();
  await expect(a.getByRole("button", { name: `우산${stamp}` })).toHaveAttribute("aria-pressed", "true");

  // a note on a place shows up on the other phone
  await a.goto("/wishlist");
  await a.getByText("광안리").first().click();
  await a.getByLabel("메모 남기기").fill(`야경 보기 ${stamp}`);
  await a.getByRole("button", { name: "메모 추가" }).click();
  await expect(a.getByText(`야경 보기 ${stamp}`)).toBeVisible();
  await b.goto("/wishlist");
  await b.getByText("광안리").first().click();
  await expect(b.getByText(`야경 보기 ${stamp}`)).toBeVisible();
});
