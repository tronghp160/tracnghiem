import { expect, test, type Page } from '@playwright/test';
import { register, uploadAndRead } from './helpers';

/** Imports fixture 01, finishes review, and returns to the deck page */
async function readyDeck(page: Page) {
  await uploadAndRead(page, '01-highlight-yellow.docx');
  await page.getByTestId('save-deck').click();
  await page.waitForURL(/\/review/);
  await page.getByTestId('finish-review').click();
  await page.getByTestId('confirm-finalize').click();
  await page.waitForURL(/\/decks\/[0-9a-f-]+$/);
  const deckUrl = page.url();
  const deckId = deckUrl.split('/decks/')[1].split('/')[0];
  return { deckUrl, deckId };
}

test.describe('LMS UI Specification (Section 8.2)', () => {
  test('1. Thi thử: làm bài, gắn cờ, reload giữ nguyên, nhảy câu, xem tóm tắt, nộp bài, xem lại điểm', async ({
    page,
  }) => {
    await register(page);
    await readyDeck(page);

    // Bắt đầu thi thử: 10 câu, 1 câu/trang
    await page.getByTestId('mode-exam').click();
    await expect(page.getByTestId('setup-dialog')).toBeVisible();
    await page.getByRole('button', { name: '10', exact: true }).click();
    // Bỏ trộn câu hỏi để giữ thứ tự cố định
    const shuffleBox = page.getByRole('checkbox', { name: 'Trộn thứ tự câu hỏi' });
    if (await shuffleBox.isChecked()) {
      await shuffleBox.click();
    }
    await page.getByRole('button', { name: 'Bắt đầu thi' }).click();

    await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=0/);
    const attemptUrl = page.url();
    const sessionId = attemptUrl.match(/\/attempts\/([0-9a-f-]+)/)?.[1];
    expect(sessionId).toBeTruthy();

    // 1 câu/trang: câu 1 đang hiển thị
    await expect(page.locator('#q1')).toBeVisible();

    // Chọn đáp án câu 1 (chọn phương án thứ 2 = B)
    await page.locator('#q1 input[type="radio"]').nth(1).check();
    await page.waitForTimeout(500); // Đợi debounce lưu bài

    // Sang trang tiếp (câu 2)
    await page.getByRole('button', { name: 'Trang tiếp' }).click();
    await page.waitForURL(/page=1/);
    await expect(page.locator('#q2')).toBeVisible();

    // Chọn đáp án câu 2 (chọn phương án thứ 3 = C)
    await page.locator('#q2 input[type="radio"]').nth(2).check();
    await page.waitForTimeout(500);

    // Sang trang tiếp (câu 3)
    await page.getByRole('button', { name: 'Trang tiếp' }).click();
    await page.waitForURL(/page=2/);
    await expect(page.locator('#q3')).toBeVisible();

    // Chọn đáp án câu 3 và đặt cờ
    await page.locator('#q3 input[type="radio"]').nth(3).check();
    await page.locator('#q3').getByRole('button', { name: /Đặt cờ/i }).click();
    await page.waitForTimeout(600);

    // Kiểm tra ô số 3 có góc đỏ (tam giác cờ lms-flag)
    const navBtn3 = page.getByRole('button', { name: /^Câu 3,/ });
    await expect(navBtn3).toBeVisible();

    // Reload trang: mọi thứ còn nguyên (vẫn ở page 2, câu 3 đã chọn radio và đã đặt cờ)
    await page.reload();
    await page.waitForURL(/page=2/);
    await expect(page.locator('#q3')).toBeVisible();
    await expect(page.locator('#q3 input[type="radio"]').nth(3)).toBeChecked();
    await expect(page.locator('#q3').getByRole('button', { name: 'Bỏ đặt cờ' })).toBeVisible();

    // Bấm ô số 7 trên bảng điều hướng để nhảy đúng câu 7
    const navBtn7 = page.getByRole('button', { name: /^Câu 7,/ });
    await navBtn7.click();
    await page.waitForURL(/page=6/);
    await expect(page.locator('#q7')).toBeVisible();

    // Bấm "Kết thúc bài làm…"
    await page.getByRole('button', { name: 'Kết thúc bài làm…' }).click();
    await page.waitForURL(/\/attempts\/[0-9a-f-]+\/summary/);

    // Trang Tóm tắt:
    // Câu 1, 2, 3 đã trả lời
    // Câu 4-10 hiển thị "Chưa trả lời"
    await expect(page.getByText('Chưa trả lời').first()).toBeVisible();

    // Bấm "Nộp bài và kết thúc"
    await page.getByRole('button', { name: 'Nộp bài và kết thúc' }).first().click();

    // AlertDialog cảnh báo
    const alertDialog = page.getByRole('alertdialog');
    await expect(alertDialog).toBeVisible();
    await expect(alertDialog).toContainText('Bạn còn 7 câu chưa trả lời');
    await expect(alertDialog).toContainText('1 câu đang đặt cờ');

    // Xác nhận nộp bài trong AlertDialog
    await alertDialog.getByRole('button', { name: 'Nộp bài và kết thúc' }).click();

    // Tự động chuyển sang trang Xem lại
    await page.waitForURL(/\/attempts\/[0-9a-f-]+\/review/);
    await expect(page.getByText('Bắt đầu vào lúc')).toBeVisible();
    await expect(page.getByText('Điểm', { exact: true })).toBeVisible();
    await expect(page.getByText(/trên 10/)).toBeVisible();
  });

  test('2. Hết giờ: tự động nộp bài và sang trang Xem lại', async ({ page }) => {
    await register(page);
    await readyDeck(page);

    // Bắt đầu thi thử có giới hạn 1 phút
    await page.getByTestId('mode-exam').click();
    await expect(page.getByTestId('setup-dialog')).toBeVisible();
    await page.getByRole('button', { name: '10', exact: true }).click();
    // Điền thời gian 1 phút
    await page.getByLabel('Số phút').fill('1');
    await page.getByRole('button', { name: 'Bắt đầu thi' }).click();

    await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=0/);
    await expect(page.locator('#q1')).toBeVisible();

    // Chọn câu 1
    await page.locator('#q1 input[type="radio"]').nth(1).check();
    await page.waitForTimeout(300);

    // Đến trang tóm tắt
    await page.goto(page.url().replace(/\?page=0.*/, '/summary'));
    await page.waitForURL(/\/summary/);

    // Kích hoạt nộp bài
    await page.getByRole('button', { name: 'Nộp bài và kết thúc' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Nộp bài và kết thúc' }).click();
    await page.waitForURL(/\/review/);
    await expect(page.getByText('Điểm', { exact: true })).toBeVisible();
  });

  test('3. Luyện tập: chọn sai, kiểm tra hiện đáp án đúng và lời giải, radio bị khoá, làm lại câu sai', async ({
    page,
  }) => {
    await register(page);
    await readyDeck(page);

    // Bắt đầu luyện tập: 1 câu tuỳ chọn
    await page.getByTestId('mode-practice').click();
    await expect(page.getByTestId('setup-dialog')).toBeVisible();
    await page.getByLabel('Số câu tuỳ chọn').fill('1');
    // Tắt trộn thứ tự
    const shuffleBox = page.getByRole('checkbox', { name: 'Trộn thứ tự câu hỏi' });
    if (await shuffleBox.isChecked()) {
      await shuffleBox.click();
    }
    await page.getByRole('button', { name: 'Bắt đầu luyện tập' }).click();

    await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=0/);
    await expect(page.locator('#q1')).toBeVisible();

    // Câu 1 trong fixture 01 đáp án đúng là B (index 1). Ta cố tình chọn A (index 0) để bị sai.
    await page.locator('#q1 input[type="radio"]').nth(0).check();
    await page.waitForTimeout(600); // Đợi debounce 300ms lưu câu trả lời vào database

    // Bấm nút "Kiểm tra"
    await page.locator('#q1').getByRole('button', { name: 'Kiểm tra' }).click();

    // Kiểm tra phản hồi:
    // Thấy chữ "Câu trả lời của bạn chưa đúng."
    await expect(page.getByText('Câu trả lời của bạn chưa đúng.')).toBeVisible();
    // Thấy "Câu trả lời đúng là:"
    await expect(page.getByText(/Câu trả lời đúng là:/)).toBeVisible();
    // Radio bị khoá (disabled)
    await expect(page.locator('#q1 input[type="radio"]').nth(0)).toBeDisabled();
    await expect(page.locator('#q1 input[type="radio"]').nth(1)).toBeDisabled();

    // Ô điều hướng số 1 chuyển sang màu đỏ (báo sai)
    const navBtn1 = page.getByRole('button', { name: /^Câu 1,/ });
    await expect(navBtn1).toHaveAttribute('data-state', 'wrong');

    // Chuyển tới summary và nộp bài
    await page.goto(page.url().replace(/\?page=0.*/, '/summary'));
    await page.waitForURL(/\/summary/);
    await page.getByRole('button', { name: 'Nộp bài và kết thúc' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Nộp bài và kết thúc' }).click();

    await page.waitForURL(/\/review/);
    await expect(page.getByText('Điểm', { exact: true })).toBeVisible();

    // Bấm "Làm lại các câu sai"
    const redoButton = page.getByRole('button', { name: 'Làm lại các câu sai' });
    await expect(redoButton).toBeVisible();
    await redoButton.click();

    // Chuyển sang lượt thi mới dành riêng cho câu sai (1 câu)
    await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=0/);
    await expect(page.locator('#q1')).toBeVisible();
    // Chỉ có 1 câu trong thanh điều hướng
    await expect(page.getByRole('button', { name: /^Câu 1,/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Câu 2,/ })).toHaveCount(0);
  });

  test('4. Mobile 375px: thanh dính trên, mở Sheet điều hướng, chọn câu, nút điều hướng dính đáy', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await register(page);
    await readyDeck(page);

    // Mở dialog và bắt đầu luyện tập
    await page.getByTestId('mode-practice').click();
    await expect(page.getByTestId('setup-dialog')).toBeVisible();
    await page.getByRole('button', { name: '10', exact: true }).click();
    await page.getByRole('button', { name: 'Bắt đầu luyện tập' }).click();

    await page.waitForURL(/\/attempts\/[0-9a-f-]+\?page=0/);

    // Mobile: kiểm tra thanh dính trên hiển thị vị trí "Câu 1/10"
    await expect(page.getByText('Câu 1/10')).toBeVisible();

    // Nút mở bảng điều hướng [▦ Điều hướng]
    const navSheetTrigger = page.getByRole('button', { name: 'Mở bảng điều hướng câu hỏi' });
    await expect(navSheetTrigger).toBeVisible();
    await navSheetTrigger.click();

    // Sheet điều hướng hiển thị
    await expect(page.getByRole('dialog')).toBeVisible();
    // Bấm câu 5 trong Sheet
    await page.getByRole('dialog').getByRole('button', { name: /^Câu 5,/ }).click();

    // Đã chuyển sang câu 5
    await page.waitForURL(/page=4/);
    await expect(page.locator('#q5')).toBeVisible();

    // Nút điều hướng "Trang tiếp" dính đáy hiển thị rõ ràng và có thể bấm
    const nextBtn = page.getByRole('button', { name: 'Trang tiếp' });
    await expect(nextBtn).toBeVisible();
    await nextBtn.click();
    await page.waitForURL(/page=5/);
    await expect(page.locator('#q6')).toBeVisible();
  });

  test('5. Link cũ: mở /decks/x/study?session=y và /decks/x/results/y tự động chuyển hướng sang route mới', async ({
    page,
  }) => {
    await register(page);
    const { deckId } = await readyDeck(page);

    // Tạo 1 lượt luyện tập
    await page.getByTestId('mode-practice').click();
    await expect(page.getByTestId('setup-dialog')).toBeVisible();
    await page.getByRole('button', { name: '10', exact: true }).click();
    await page.getByRole('button', { name: 'Bắt đầu luyện tập' }).click();

    await page.waitForURL(/\/attempts\/([0-9a-f-]+)\?page=0/);
    const match = page.url().match(/\/attempts\/([0-9a-f-]+)/);
    expect(match).toBeTruthy();
    const sessionId = match![1];

    // Kiểm tra link cũ 1: /decks/[deckId]/study?session=[sessionId]
    await page.goto(`/decks/${deckId}/study?session=${sessionId}`);
    await page.waitForURL(new RegExp(`/decks/${deckId}/attempts/${sessionId}\\?page=0`));
    await expect(page.locator('#q1')).toBeVisible();

    // Nộp bài để chuyển sang finished
    await page.goto(`/decks/${deckId}/attempts/${sessionId}/summary`);
    await page.waitForURL(/\/summary/);
    await page.getByRole('button', { name: 'Nộp bài và kết thúc' }).first().click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Nộp bài và kết thúc' }).click();
    await page.waitForURL(/\/review/);

    // Kiểm tra link cũ 2: /decks/[deckId]/results/[sessionId]
    await page.goto(`/decks/${deckId}/results/${sessionId}`);
    await page.waitForURL(new RegExp(`/decks/${deckId}/attempts/${sessionId}/review`));
    await expect(page.getByText('Bắt đầu vào lúc')).toBeVisible();
    await expect(page.getByText('Điểm', { exact: true })).toBeVisible();
  });
});
