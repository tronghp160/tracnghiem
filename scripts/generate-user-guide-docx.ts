import fs from 'node:fs';
import path from 'node:path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

// Color Palette (LMS Design System)
const COLOR_PRIMARY = '0F6CBF';      // LMS Blue
const COLOR_NAVY = '1E3A5F';         // LMS Dark Navy Header
const COLOR_TEXT = '1F2937';         // Dark Gray text
const COLOR_MUTED = '4B5563';        // Muted Gray text
const COLOR_BORDER = 'D1D5DB';       // Light Border
const COLOR_WARN_BG = 'FFFBEB';      // Light Amber
const COLOR_WARN_BORDER = 'F59E0B';  // Amber
const COLOR_INFO_BG = 'F0F9FF';      // Light Blue
const COLOR_INFO_BORDER = '0284C7';  // Cyan/Blue
const COLOR_TIP_BG = 'F0FDF4';       // Light Green
const COLOR_TIP_BORDER = '22C55E';   // Green

// Helper: Spacing configuration
const standardSpacing = { line: 280, before: 100, after: 100 };

function title(main: string, sub: string): Paragraph[] {
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 120 },
      children: [
        new TextRun({
          text: main,
          bold: true,
          size: 40, // 20pt
          color: COLOR_NAVY,
          font: 'Arial',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 360 },
      children: [
        new TextRun({
          text: sub,
          italics: true,
          size: 24, // 12pt
          color: COLOR_MUTED,
          font: 'Arial',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 300 },
      children: [
        new TextRun({
          text: 'Phiên bản tài liệu: 2.5 · Cập nhật mới nhất · Chuẩn LMS Đại học',
          size: 20, // 10pt
          color: COLOR_PRIMARY,
          bold: true,
          font: 'Arial',
        }),
      ],
    }),
  ];
}

function h1(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 140 },
    border: {
      bottom: { color: COLOR_NAVY, space: 6, style: BorderStyle.SINGLE, size: 12 },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 30, // 15pt
        color: COLOR_NAVY,
        font: 'Arial',
      }),
    ],
  });
}

function h2(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100 },
    children: [
      new TextRun({
        text,
        bold: true,
        size: 25, // 12.5pt
        color: COLOR_PRIMARY,
        font: 'Arial',
      }),
    ],
  });
}

function p(text: string, options: { bold?: boolean; italics?: boolean; color?: string } = {}): Paragraph {
  return new Paragraph({
    spacing: standardSpacing,
    children: [
      new TextRun({
        text,
        bold: options.bold,
        italics: options.italics,
        color: options.color || COLOR_TEXT,
        size: 22, // 11pt
        font: 'Arial',
      }),
    ],
  });
}

function pLead(text: string): Paragraph {
  return new Paragraph({
    spacing: { line: 290, before: 120, after: 140 },
    children: [
      new TextRun({
        text,
        size: 23, // 11.5pt
        color: COLOR_TEXT,
        font: 'Arial',
      }),
    ],
  });
}

function bullet(prefix: string, body: string): Paragraph {
  return new Paragraph({
    spacing: { line: 270, before: 60, after: 60 },
    bullet: { level: 0 },
    children: [
      new TextRun({ text: prefix ? `${prefix}: ` : '', bold: !!prefix, color: COLOR_TEXT, size: 22, font: 'Arial' }),
      new TextRun({ text: body, color: COLOR_TEXT, size: 22, font: 'Arial' }),
    ],
  });
}

function callout(title: string, body: string, type: 'info' | 'tip' | 'warning' = 'info'): Table {
  const bg = type === 'warning' ? COLOR_WARN_BG : type === 'tip' ? COLOR_TIP_BG : COLOR_INFO_BG;
  const border = type === 'warning' ? COLOR_WARN_BORDER : type === 'tip' ? COLOR_TIP_BORDER : COLOR_INFO_BORDER;
  const icon = type === 'warning' ? '⚠️ LƯU Ý QUAN TRỌNG: ' : type === 'tip' ? '💡 MẸO HỮU ÍCH: ' : 'ℹ️ THÔNG TIN: ';

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.NONE },
      bottom: { style: BorderStyle.NONE },
      right: { style: BorderStyle.NONE },
      left: { style: BorderStyle.SINGLE, size: 24, color: border },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: bg },
            margins: { top: 140, bottom: 140, left: 180, right: 180 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 60 },
                children: [
                  new TextRun({
                    text: `${icon}${title}`,
                    bold: true,
                    size: 22,
                    color: type === 'warning' ? 'B45309' : type === 'tip' ? '15803D' : '0369A1',
                    font: 'Arial',
                  }),
                ],
              }),
              new Paragraph({
                spacing: { before: 0, after: 0, line: 270 },
                children: [
                  new TextRun({
                    text: body,
                    size: 21,
                    color: COLOR_TEXT,
                    font: 'Arial',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function createTable(headers: string[], rows: string[][], colWidthsPct: number[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
      left: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
      right: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E5E7EB' },
    },
    rows: [
      // Header Row
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (h, i) =>
            new TableCell({
              width: { size: colWidthsPct[i] ?? 20, type: WidthType.PERCENTAGE },
              shading: { fill: COLOR_NAVY },
              margins: { top: 120, bottom: 120, left: 140, right: 140 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 21, font: 'Arial' })],
                }),
              ],
            }),
        ),
      }),
      // Data Rows
      ...rows.map((row, rIdx) => {
        const isEven = rIdx % 2 === 1;
        return new TableRow({
          children: row.map(
            (cell, cIdx) =>
              new TableCell({
                width: { size: colWidthsPct[cIdx] ?? 20, type: WidthType.PERCENTAGE },
                shading: isEven ? { fill: 'F9FAFB' } : undefined,
                margins: { top: 100, bottom: 100, left: 140, right: 140 },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: cell, size: 21, color: COLOR_TEXT, font: 'Arial' })],
                  }),
                ],
              }),
          ),
        });
      }),
    ],
  });
}

export function buildDocument(): Document {
  const children: (Paragraph | Table)[] = [];

  // ==========================================
  // TITLE & OVERVIEW
  // ==========================================
  children.push(
    ...title(
      'HƯỚNG DẪN SỬ DỤNG HỆ THỐNG ÔN THI TRẮC NGHIỆM ÔNNHANH',
      'Cẩm nang toàn diện từ A – Z dành cho Sinh viên và Giảng viên ôn luyện thi trắc nghiệm',
    ),
  );

  children.push(h1('1. GIỚI THIỆU CHUNG VỀ NỀN TẢNG ÔNNHANH'));
  children.push(
    pLead(
      'ÔnNhanh là nền tảng ôn thi trắc nghiệm trực tuyến chuyên sâu, được thiết kế theo đúng chuẩn giao diện và quy trình thi của các hệ thống khảo thí đại học hàng đầu (Moodle LMS). Hệ thống giúp sinh viên chuyển đổi các file đề cương ôn tập dạng tài liệu Word hoặc PDF thành các bài trắc nghiệm thông minh, hỗ trợ tự học, tự kiểm tra kiến thức và đánh giá năng lực một cách chân thực nhất.',
    ),
  );

  children.push(h2('1.1 Những ưu điểm vượt trội'));
  children.push(
    bullet('Giao diện chuẩn thi trường (LMS)', 'Tái hiện không gian thi giống 100% trang thi trực tuyến của các trường đại học, giúp làm quen áp lực phòng thi, thao tác không bị bỡ ngỡ.'),
  );
  children.push(
    bullet('Nhận diện thông minh từ tài liệu sẵn có', 'Đọc trực tiếp các file Word (.docx) và PDF. Tự động nhận diện câu hỏi, các phương án A/B/C/D và phát hiện đáp án đúng bằng 6 thuật toán quang học & cấu trúc văn bản.'),
  );
  children.push(
    bullet('Lộ trình học theo phần (Chia nhỏ 252 câu)', 'Giải quyết triệt để vấn đề "ngợp" khi file tài liệu có hàng trăm câu. Tự động chia thành các chặng 10, 20, 25, 30 câu để ôn từng ngày, theo dõi tiến độ từng mốc.'),
  );
  children.push(
    bullet('Bảo mật tuyệt đối trên trình duyệt', 'File đề cương của bạn được xử lý trực tiếp ngay tại trình duyệt (Client-side parser), không tải file gốc lên server giúp tốc độ cực nhanh và bảo mật riêng tư 100%.'),
  );
  children.push(
    bullet('Chế độ chống mất kết nối (Offline Mode)', 'Khi gặp sự cố rớt mạng trong lúc làm bài, câu trả lời vẫn được lưu an toàn tại máy và tự động đồng bộ khi có kết nối trở lại.'),
  );

  // ==========================================
  // TÀI KHOẢN
  // ==========================================
  children.push(h1('2. TÀI KHOẢN & ĐĂNG NHẬP'));
  children.push(p('Để dữ liệu học tập, lịch sử các lượt thi và danh sách câu sai được lưu trữ xuyên suốt trên nhiều thiết bị (điện thoại, máy tính, tablet), bạn cần đăng nhập tài khoản.'));

  children.push(h2('2.1 Đăng ký tài khoản'));
  children.push(bullet('Bước 1', 'Truy cập trang chủ hoặc bấm nút "Đăng ký" ở góc trên bên phải màn hình.'));
  children.push(bullet('Bước 2', 'Nhập đầy đủ Họ tên, Địa chỉ Email và Mật khẩu (tối thiểu 8 ký tự).'));
  children.push(bullet('Bước 3', 'Bấm nút "Tạo tài khoản". Sau khi đăng ký thành công, hệ thống sẽ tự động đăng nhập và đưa bạn vào Bảng điều khiển (Dashboard).'));

  children.push(h2('2.2 Quản lý tài khoản & Đổi mật khẩu'));
  children.push(p('Tại thanh điều hướng trên cùng, bấm vào ảnh đại diện hoặc tên tài khoản của bạn → chọn "Cài đặt" (/settings) để:'));
  children.push(bullet('Đổi thông tin cá nhân', 'Cập nhật lại họ tên hiển thị.'));
  children.push(bullet('Đổi mật khẩu', 'Nhập mật khẩu hiện tại và thiết lập mật khẩu mới khi cần tăng tính bảo mật.'));
  children.push(bullet('Đăng xuất', 'Bấm "Đăng xuất" khi sử dụng máy tính công cộng hoặc thư viện để bảo vệ dữ liệu.'));

  // ==========================================
  // CHUẨN BỊ ĐỀ CƯƠNG & IMPORT
  // ==========================================
  children.push(h1('3. CHUẨN BỊ ĐỀ CƯƠNG & TẢI LÊN (IMPORT BỘ ĐỀ)'));
  children.push(
    pLead(
      'ÔnNhanh có bộ phân tích (Parser) mạnh mẽ, đọc được hầu hết các định dạng đề cương thông dụng. Tuy nhiên, để hệ thống nhận diện đạt độ chính xác 100%, bạn nên lưu ý các quy chuẩn dưới đây.',
    ),
  );

  children.push(h2('3.1 Quy chuẩn cấu trúc văn bản'));
  children.push(bullet('Câu hỏi', 'Bắt đầu bằng từ "Câu 1:", "Câu 2.", "CÂU 3:", "Bài 1:",... Dấu hai chấm hoặc dấu chấm theo sau.'));
  children.push(bullet('Phương án lựa chọn', 'Bắt đầu bằng chữ cái in hoa "A.", "B.", "C.", "D." (hoặc "A)", "B)"). Các phương án có thể nằm trên từng dòng riêng biệt, hoặc nằm cùng một dòng cách nhau bởi phím Tab / nhiều khoảng trắng.'));
  children.push(bullet('Tiêu đề chương/bài', 'Nên nằm riêng một dòng độc lập (ví dụ: "Chương 1: Khái niệm cơ bản", "Phần I: Tổng quan"). Hệ thống sẽ tự động nhận diện và gom các câu hỏi vào đúng từng chương.'));

  children.push(h2('3.2 Các cách đánh dấu đáp án đúng được hỗ trợ'));
  children.push(
    createTable(
      ['Cách đánh dấu', 'Mô tả & Ví dụ', 'Mức độ ưu tiên'],
      [
        ['Tô nền chữ (Highlight dạ quang)', 'Dùng bút dạ quang màu vàng, xanh lá, xanh dương tô lên phương án đúng (vd: B. Hà Nội).', 'Rất cao (Khuyên dùng)'],
        ['In đậm (Bold) hoặc Gạch chân (Underline)', 'Chỉ phương án đúng được in đậm hoặc gạch chân, các phương án còn lại giữ bình thường.', 'Cao'],
        ['Đổi màu chữ (Text Color)', 'Chữ của đáp án đúng được đổi sang màu đỏ hoặc xanh lá, khác biệt với màu chữ đen mặc định.', 'Cao'],
        ['Ký hiệu đánh dấu (* hoặc ✓)', 'Đặt dấu sao hoặc dấu tích trước/sau phương án (vd: *C. Chủ nghĩa Mác hoặc C. Chủ nghĩa Mác ✓).', 'Trung bình'],
        ['Dòng đáp án dưới câu', 'Có dòng văn bản "Đáp án: B" hoặc "Đ/A: B" nằm ngay bên dưới 4 phương án.', 'Cao'],
        ['Bảng đáp án cuối tài liệu', 'Có bảng tra ở cuối tài liệu (ví dụ: 1-A, 2-C, 3-B, 4-D...).', 'Tự động quét'],
      ],
      [28, 52, 20],
    ),
  );

  children.push(h2('3.3 Xử lý các loại file đặc thù'));
  children.push(
    callout(
      'Mẹo xử lý các định dạng file khác nhau',
      '• File .doc cũ: Hãy mở file trong Microsoft Word, chọn File → Save As → chọn định dạng .docx.\n• File PDF: ÔnNhanh đọc rất tốt các file PDF có văn bản (Text PDF). Nếu là file PDF scan/ảnh chụp, hệ thống sẽ không đọc được chữ — hãy chuyển đổi OCR sang file Word trước.\n• Lỗi font chữ (TCVN3 / .VnTime): Mở Word, bôi đen toàn bộ (Ctrl+A), dùng Unikey (Ctrl+Shift+F6) chuyển mã sang Unicode rồi lưu lại.',
      'tip',
    ),
  );

  children.push(h2('3.4 Các bước tải lên (Import)'));
  children.push(bullet('Bước 1', 'Bấm vào menu "Tải đề cương" (/import) trên thanh điều hướng.'));
  children.push(bullet('Bước 2', 'Kéo thả file .docx hoặc .pdf của bạn vào khung tải lên (hoặc chọn tab "Dán văn bản" nếu muốn copy-paste trực tiếp).'));
  children.push(bullet('Bước 3', 'Hệ thống tự động phân tích trong 1-3 giây và hiển thị bản xem trước.'));

  // ==========================================
  // ĐỐI CHIẾU & CHỈNH SỬA
  // ==========================================
  children.push(h1('4. ĐỐI CHIẾU & CHỈNH SỬA BỘ ĐỀ (REVIEW & QUICK-FIX)'));
  children.push(
    p(
      'Sau khi phân tích tài liệu, hệ thống đưa bạn đến màn hình Đối chiếu. Đây là bước cực kỳ quan trọng giúp bạn kiểm soát chất lượng câu hỏi trước khi học, đảm bảo không có câu hỏi nào bị thiếu đáp án.',
    ),
  );

  children.push(h2('4.1 Bảng tóm tắt đối chiếu'));
  children.push(p('Ở đầu trang, bạn sẽ thấy thông tin tổng hợp:'));
  children.push(bullet('Tổng số câu hỏi phát hiện', 'Số lượng câu hỏi hệ thống đã tách được.'));
  children.push(bullet('Độ bao phủ đáp án (Coverage)', 'Tỉ lệ phần trăm số câu đã tìm thấy đáp án đúng. Lý tưởng nhất là 100%.'));
  children.push(bullet('Kiểu đánh dấu phát hiện', 'Hệ thống chỉ rõ đã phát hiện đáp án dựa trên phương thức nào (Highlight, In đậm, Dòng đáp án...). Nếu hệ thống nhận diện sai kiểu, bạn có thể bấm "Chọn kiểu khác" để đổi lại.'));

  children.push(h2('4.2 Sửa nhanh đáp án (Quick-Fix)'));
  children.push(
    p(
      'Nếu có câu hỏi bị đánh dấu màu vàng cam (nghi ngờ thiếu đáp án hoặc đáp án chưa rõ): Bạn chỉ cần bấm trực tiếp vào chữ cái A, B, C hoặc D của phương án đúng để gán lại đáp án ngay tức thì mà không cần phải gõ lại văn bản.',
    ),
  );
  children.push(
    bullet('Loại trừ câu hỏi', 'Nếu có câu hỏi bị lỗi hoặc câu đề tài thảo luận không cần học, bấm vào biểu tượng "Mắt" hoặc "Loại trừ" để hệ thống bỏ qua câu đó trong các bài thi.'),
  );
  children.push(
    bullet('Hoàn tất đối chiếu', 'Khi đã hài lòng, bấm nút màu xanh "Hoàn tất đối chiếu và Bắt đầu học". Bộ đề sẽ chuyển sang trạng thái "Sẵn sàng" (Ready).'),
  );

  // ==========================================
  // LỘ TRÌNH HỌC THEO PHẦN (CHIA NHỎ 252 CÂU)
  // ==========================================
  children.push(h1('5. TÍNH NĂNG MỚI: LỘ TRÌNH HỌC THEO PHẦN (CHIA NHỎ BỘ ĐỀ)'));
  children.push(
    pLead(
      'Khi một tài liệu đề cương có số lượng câu rất lớn (ví dụ: 252 câu, 300 câu, 500 câu), việc học một mạch toàn bộ đề cương là quá tải và dễ nản lòng. Tính năng "Lộ trình học theo phần" được sinh ra nhằm giải quyết chính xác bài toán này.',
    ),
  );

  children.push(h2('5.1 Nguyên lý "Mục nhỏ trong Mục lớn"'));
  children.push(
    p(
      'Toàn bộ câu hỏi vẫn nằm nguyên vẹn trong một Bộ đề duy nhất (không nhân bản ra nhiều bộ đề rác). Ngay tại trang chi tiết bộ đề, hệ thống sẽ tự động chia nhỏ danh sách câu hỏi thành các chặng nối tiếp nhau:',
    ),
  );
  children.push(bullet('Phần 1', 'Từ Câu 1 đến Câu 25 (25 câu)'));
  children.push(bullet('Phần 2', 'Từ Câu 26 đến Câu 50 (25 câu)'));
  children.push(bullet('Phần 3', 'Từ Câu 51 đến Câu 75 (25 câu)'));
  children.push(bullet('...', 'Tiếp tục cho đến hết đề cương'));
  children.push(bullet('Phần 11', 'Từ Câu 251 đến Câu 252 (2 câu còn lại)'));

  children.push(h2('5.2 Bộ chọn số câu linh hoạt'));
  children.push(
    p(
      'Người học có toàn quyền chọn kích thước của mỗi phần học cho phù hợp với khả năng tiếp thu của mình thông qua thanh bấm nhanh:',
    ),
  );
  children.push(bullet('[ 10 câu ]', 'Phù hợp ôn tập nhanh trong 10-15 phút giờ giải lao.'));
  children.push(bullet('[ 20 câu ]', 'Mức độ tiêu chuẩn để luyện tập mỗi ngày.'));
  children.push(bullet('[ 25 câu ]', 'Mức khuyến nghị tối ưu cho các đề cương 100 - 300 câu.'));
  children.push(bullet('[ 30 câu ] hoặc [ 50 câu ]', 'Phù hợp ôn luyện cường độ cao trước kỳ thi.'));
  children.push(bullet('[ Tùy chỉnh ]', 'Nhập bất kỳ số câu nào bạn mong muốn (ví dụ 15, 35, 40 câu).'));
  children.push(
    callout(
      'Ghi nhớ thông minh',
      'Hệ thống tự động ghi nhớ kích thước phần bạn đã chọn. Ở các lần đăng nhập sau hoặc khi mở các bộ đề khác, hệ thống sẽ tự động áp dụng đúng kích thước ưa thích này.',
      'tip',
    ),
  );

  children.push(h2('5.3 Theo dõi tiến độ độc lập của từng phần'));
  children.push(
    p(
      'Mỗi hàng trong bảng Lộ trình học đại diện cho một phần, đi kèm các chỉ số thống kê minh bạch:',
    ),
  );
  children.push(bullet('Tiến độ làm bài', 'Hiển thị rõ ràng (ví dụ: 18/25 câu) kèm thanh tiến độ trực quan.'));
  children.push(bullet('Tỉ lệ chính xác (%)', 'Hiển thị phần trăm câu bạn trả lời đúng trong riêng phần đó (ví dụ: 92%). Tỉ lệ >= 80% sẽ được tô màu xanh lá nổi bật.'));
  children.push(bullet('Huy hiệu trạng thái', '• [Chưa học] (Màu xám): Chưa làm câu nào trong phần này.\n• [Đang học] (Màu vàng cam): Đã làm dở một số câu.\n• [Đã xong] (Màu xanh lá): Đã hoàn thành toàn bộ các câu trong phần.'));

  children.push(h2('5.4 Bắt đầu học riêng từng phần'));
  children.push(
    p(
      'Bên cạnh mỗi phần có 2 nút hành động nhanh:',
    ),
  );
  children.push(bullet('Nút "Luyện tập" / "Tiếp tục" / "Làm lại"', 'Vào thẳng màn hình làm bài của đúng các câu trong phần đó. Có tính năng kiểm tra đáp án tức thì cho từng câu.'));
  children.push(bullet('Nút "Thi"', 'Khởi tạo bài thi thử có bấm giờ riêng cho phần đó (thời gian tính theo chuẩn 1.5 phút/câu), giúp rèn luyện phản xạ nhanh.'));

  // ==========================================
  // 4 CHẾ ĐỘ ÔN TẬP
  // ==========================================
  children.push(h1('6. HƯỚNG DẪN 4 CHẾ ĐỘ ÔN TẬP CHUYÊN SÂU'));
  children.push(
    p(
      'Ngoài việc học theo từng phần chia nhỏ, tại đầu trang bộ đề luôn có 4 nút chế độ học chuyên sâu phục vụ các mục đích ôn tập khác nhau:',
    ),
  );

  children.push(
    createTable(
      ['Chế độ học', 'Đặc điểm & Cơ chế hoạt động', 'Khi nào nên sử dụng?'],
      [
        [
          '1. Luyện tập (Practice)',
          '• Chọn đáp án là có thể bấm "Kiểm tra" để biết đúng/sai ngay.\n• Có giải thích chi tiết đáp án chuẩn.\n• Không giới hạn thời gian làm bài.',
          'Giai đoạn đầu khi mới đọc đề cương, cần học và nhớ kiến thức từng câu.',
        ],
        [
          '2. Thi thử (Exam)',
          '• Có đồng hồ đếm ngược tính giờ nghiêm ngặt.\n• Có thể đổi đáp án tự do trước khi nộp bài.\n• Chỉ chấm điểm và hiển thị kết quả sau khi bấm "Nộp bài và kết thúc".',
          'Giai đoạn trước ngày thi thật 1-2 tuần, cần kiểm tra tổng quan năng lực và luyện căn giờ.',
        ],
        [
          '3. Ôn câu sai (Wrong Review)',
          '• Tự động lọc ra toàn bộ các câu bạn từng làm sai trong các lượt làm bài trước đó.\n• Mỗi khi bạn làm ĐÚNG lại câu đó 1 lần, câu đó sẽ tự động rời khỏi danh sách câu sai.',
          'Sau mỗi đợt làm đề, cần dọn sạch các "lỗ hổng kiến thức" để không bị lặp lại lỗi cũ.',
        ],
        [
          '4. Câu đặt cờ (Starred ★)',
          '• Tập hợp các câu hỏi bạn đã bấm icon cờ ⚑ hoặc ngôi sao ★ trong lúc làm bài.\n• Dễ dàng xem lại các câu bẫy, câu khó hoặc câu phân loại cao.',
          'Dùng để tổng ôn các câu hỏi khó trước giờ vào phòng thi.',
        ],
      ],
      [22, 53, 25],
    ),
  );

  // ==========================================
  // MÀN HÌNH LÀM BÀI CHUẨN LMS
  // ==========================================
  children.push(h1('7. CHI TIẾT MÀN HÌNH LÀM BÀI CHUẨN THI TRƯỜNG (LMS)'));
  children.push(
    pLead(
      'Màn hình làm bài được tối ưu hóa theo bố cục thi trắc nghiệm chuẩn Moodle LMS, đem lại trải nghiệm chuyên nghiệp, tập trung tối đa.',
    ),
  );

  children.push(h2('7.1 Cột nội dung câu hỏi (Bên trái)'));
  children.push(bullet('Khung thông tin câu hỏi', 'Nằm bên trái mỗi câu: Hiển thị "Câu hỏi X", trạng thái "Chưa trả lời" hoặc "Đã lưu câu trả lời", điểm số "Đạt điểm 1,00", và nút "⚑ Đặt cờ" để đánh dấu xem lại sau.'));
  children.push(bullet('Đề bài & Các lựa chọn', 'Nằm trong khung nền xanh nhạt đặc trưng: Gồm nội dung câu hỏi và 4 lựa chọn tương ứng radio a, b, c, d. Bạn có thể bấm chọn bằng chuột, chạm màn hình điện thoại hoặc gõ phím.'));
  children.push(bullet('Nút "Kiểm tra" (Chế độ Luyện tập)', 'Bấm vào để hệ thống lập tức báo câu trả lời của bạn Đúng (màu xanh lá) hay Sai (màu đỏ) kèm đáp án chính xác.'));
  children.push(bullet('Nút "Xoá lựa chọn của tôi"', 'Cho phép hủy phương án đã chọn để quay về trạng thái chưa trả lời nếu bạn phân vân.'));

  children.push(h2('7.2 Cột điều hướng & Đồng hồ (Bên phải / Sidebar)'));
  children.push(bullet('Đồng hồ đếm ngược', 'Hiển thị chính xác thời gian còn lại (chế độ Thi thử). Khi thời gian dưới 5 phút, đồng hồ sẽ đổi sang màu cảnh báo; khi hết giờ hệ thống sẽ tự động nộp bài để bảo lưu điểm số.'));
  children.push(bullet('Lưới ô số Điều hướng bài thi', 'Mỗi ô vuông đại diện cho 1 câu hỏi:\n• Nửa dưới màu xám: Đã trả lời và đã lưu.\n• Viền đậm: Câu hỏi đang hiển thị trên màn hình.\n• Góc tam giác màu đỏ: Câu hỏi đang được Đặt cờ theo dõi.'));
  children.push(bullet('Tính năng Phân đoạn thông minh (Chunks)', 'Với các bài thi dài trên 60 câu, bảng điều hướng tự động chia thành các nhóm 50 câu (1–50, 51–100...) và có ô tìm nhanh "Nhảy đến câu", giúp bạn không bao giờ phải cuộn mỏi tay.'));
  children.push(bullet('Nút "Kết thúc bài làm..."', 'Bấm để chuyển sang bước xem lại danh sách câu trước khi nộp bài chính thức.'));

  // ==========================================
  // NỘP BÀI & XEM LẠI BÀI THI
  // ==========================================
  children.push(h1('8. NỘP BÀI, CHẤM ĐIỂM & XEM LẠI BÀI THI'));

  children.push(h2('8.1 Tóm tắt bài làm (Attempt Summary)'));
  children.push(
    p(
      'Sau khi bấm "Kết thúc bài làm...", bạn sẽ đến trang Tóm tắt. Tại đây, hệ thống liệt kê toàn bộ số câu và trạng thái "Đã lưu câu trả lời" hoặc "Chưa trả lời". Bạn có thể bấm "Quay lại bài làm" để tiếp tục làm các câu còn trống, hoặc bấm "Nộp bài và kết thúc" để chốt điểm.',
    ),
  );

  children.push(h2('8.2 Bảng kết quả & Chấm điểm theo thang điểm 10,00'));
  children.push(
    p(
      'Ngay sau khi nộp bài, hệ thống hiển thị bảng kết quả khảo thí chính thức:',
    ),
  );
  children.push(bullet('Thời gian bắt đầu & Thời gian hoàn thành', 'Ghi nhận chính xác ngày giờ làm bài.'));
  children.push(bullet('Thời gian thực hiện', 'Tổng số phút, giây bạn đã sử dụng để hoàn thành bài thi.'));
  children.push(bullet('Điểm số quy đổi', 'Quy đổi theo thang điểm 10,00 chuẩn đại học (ví dụ: Đạt 8,40 trên 10,00 - 84%).'));
  children.push(bullet('So sánh với lần thi trước', 'Hiển thị bạn tiến bộ hay giảm sút bao nhiêu % so với lượt thi gần nhất.'));

  children.push(h2('8.3 Xem lại chi tiết từng câu (Review Attempt)'));
  children.push(
    p(
      'Trang Xem lại hiển thị toàn bộ bài thi của bạn với đầy đủ màu sắc trực quan:\n• Câu làm đúng: Đóng khung màu xanh lá, hiển thị "Đạt 1,00 trên 1,00".\n• Câu làm sai: Đóng khung màu đỏ, đánh dấu rõ phương án bạn đã chọn sai và chỉ rõ "Câu trả lời đúng là: ...".\n• Nút "Sửa nhanh đáp án": Nếu bạn là chủ sở hữu bộ đề và phát hiện một câu trong đề cương gốc bị ghi sai đáp án, bạn có thể sửa trực tiếp tại đây để hệ thống tự động chấm lại điểm cho bạn.',
    ),
  );

  // ==========================================
  // CHIẾN LƯỢC ÔN THI ĐẠT ĐIỂM CAO
  // ==========================================
  children.push(h1('9. CHIẾN LƯỢC ÔN THI ĐẠT ĐIỂM CAO VỚI ÔNNHANH'));
  children.push(
    pLead(
      'Phương pháp học tập khoa học đóng vai trò quyết định 80% kết quả thi cử. Dưới đây là lộ trình ôn thi 3 giai đoạn được các thủ khoa áp dụng thành công trên ÔnNhanh:',
    ),
  );

  children.push(h2('Giai đoạn 1: Chia để trị (Học theo phần nhỏ)'));
  children.push(bullet('Mục tiêu', 'Nạp toàn bộ kiến thức của đề cương mà không bị áp lực hay quá tải.'));
  children.push(bullet('Hành động', 'Chọn kích thước 20 hoặc 25 câu/phần. Mỗi ngày hoàn thành dứt điểm 1-2 phần ở chế độ Luyện tập. Khi gặp câu hay hoặc câu khó nhớ, bấm ngay nút "Đặt cờ ⚑".'));

  children.push(h2('Giai đoạn 2: Khắc phục điểm yếu (Ôn câu sai)'));
  children.push(bullet('Mục tiêu', 'Đảm bảo không bao giờ bị mất điểm ở những câu đã từng làm sai.'));
  children.push(bullet('Hành động', 'Vào chế độ "Ôn câu sai". Làm lại cho đến khi danh sách câu sai trở về con số 0. Làm đúng một lần là câu đó tự động được giải phóng khỏi danh sách.'));

  children.push(h2('Giai đoạn 3: Tổng lực phòng thi (Thi thử bấm giờ)'));
  children.push(bullet('Mục tiêu', 'Rèn luyện tốc độ đọc đề, tâm lý phòng thi và khả năng phân bổ thời gian.'));
  children.push(bullet('Hành động', 'Mở chế độ "Thi thử", làm bài với số lượng câu tương đương đề thi thật (ví dụ 40 hoặc 50 câu). Kiểm tra xem mình có hoàn thành trong thời gian quy định không. Lặp lại 2-3 lần đến khi điểm số đạt từ 8.5 trở lên.'));

  // ==========================================
  // CÂU HỎI THƯỜNG GẶP (FAQ)
  // ==========================================
  children.push(h1('10. CÂU HỎI THƯỜNG GẶP (FAQ)'));

  children.push(
    createTable(
      ['Câu hỏi', 'Giải đáp chi tiết'],
      [
        ['Tài liệu đề cương của tôi có bị lộ không?', 'Tuyệt đối không. Quá trình đọc file diễn ra hoàn toàn tại trình duyệt của bạn (Client-side). Server chỉ lưu trữ dữ liệu câu hỏi trong tài khoản riêng của bạn, không ai khác có thể truy cập được.'],
        ['Tại sao file của tôi không nhận diện được đáp án?', 'Hãy kiểm tra lại xem trong file Word bạn đã tô dạ quang, in đậm hoặc có dòng "Đáp án: B" chưa. Nếu là file PDF scan dạng hình ảnh chụp, bạn cần dùng phần mềm OCR chuyển thành chữ trước khi tải lên.'],
        ['Tôi có thể học trên điện thoại được không?', 'Hoàn toàn được. Giao diện ÔnNhanh được tối ưu hiển thị 100% trên điện thoại (Responsive), có thanh điều hướng nổi và nút chọn câu rất nhạy và dễ thao tác.'],
        ['Nếu đang làm bài thi mà bị rớt mạng thì sao?', 'Hệ thống tích hợp chế độ Offline an toàn. Bạn vẫn tiếp tục làm bài bình thường, câu trả lời được lưu tạm tại máy và sẽ đồng bộ ngay khi mạng ổn định trở lại.'],
        ['Tôi có thể chia sẻ bộ đề cho bạn bè không?', 'Có. Bạn có thể chuyển trạng thái bộ đề sang "Công khai" trong phần Cài đặt bộ đề để gửi link cho bạn bè cùng luyện tập.'],
      ],
      [35, 65],
    ),
  );

  // Footer & Closing
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 100 },
      children: [
        new TextRun({
          text: 'Chúc các bạn sinh viên ôn tập thật tốt và đạt kết quả cao nhất trong mọi kỳ thi!',
          bold: true,
          italics: true,
          size: 24,
          color: COLOR_PRIMARY,
          font: 'Arial',
        }),
      ],
    }),
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 0 },
      children: [
        new TextRun({
          text: 'Đội ngũ phát triển ÔnNhanh · Nền tảng ôn thi trắc nghiệm thông minh',
          size: 20,
          color: COLOR_MUTED,
          font: 'Arial',
        }),
      ],
    }),
  );

  return new Document({
    styles: {
      default: {
        document: {
          run: { font: 'Arial', size: 22, color: COLOR_TEXT },
          paragraph: { spacing: standardSpacing },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,    // 1 inch = 1440 dxa (2.54 cm standard)
              bottom: 1440,
              left: 1440,
              right: 1440,
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'ÔnNhanh · Tài liệu Hướng dẫn sử dụng từ A đến Z',
                    size: 18,
                    color: COLOR_MUTED,
                    font: 'Arial',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'Trang ',
                    size: 18,
                    color: COLOR_MUTED,
                    font: 'Arial',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 18,
                    color: COLOR_MUTED,
                    font: 'Arial',
                  }),
                  new TextRun({
                    text: ' / ',
                    size: 18,
                    color: COLOR_MUTED,
                    font: 'Arial',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 18,
                    color: COLOR_MUTED,
                    font: 'Arial',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

// Generate the document
async function main() {
  const doc = buildDocument();
  const buffer = await Packer.toBuffer(doc);

  const filename = 'Huong-Dan-Su-Dung-OnNhanh-Tu-A-Den-Z.docx';
  const outPathRoot = path.join(process.cwd(), filename);
  fs.writeFileSync(outPathRoot, buffer);
  console.log(`✅ Đã xuất file Word thành công tại: ${outPathRoot}`);
  console.log(`📦 Kích thước file: ${(buffer.length / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error('Lỗi tạo file Word:', err);
  process.exit(1);
});
