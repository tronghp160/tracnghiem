// Realistic sample content (Chủ nghĩa xã hội khoa học) used to build the sample .docx and .pdf files.

export interface Q {
  stem: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
}

export const chapters: { title: string; questions: Q[] }[] = [
  {
    title: 'Chương 1: Nhập môn chủ nghĩa xã hội khoa học',
    questions: [
      {
        stem: 'Chủ nghĩa Mác – Lênin gồm mấy bộ phận cấu thành cơ bản?',
        options: ['Hai bộ phận', 'Ba bộ phận', 'Bốn bộ phận', 'Năm bộ phận'],
        answer: 1,
      },
      {
        stem: 'Ba bộ phận cấu thành chủ nghĩa Mác – Lênin là:',
        options: [
          'Triết học, kinh tế chính trị, chủ nghĩa xã hội khoa học',
          'Triết học, lịch sử, chủ nghĩa xã hội khoa học',
          'Kinh tế học, xã hội học, chủ nghĩa xã hội khoa học',
          'Triết học, đạo đức học, kinh tế chính trị',
        ],
        answer: 0,
      },
      {
        stem: 'Người sáng lập chủ nghĩa xã hội khoa học là:',
        options: ['Xanh Xi-mông', 'Phu-ri-ê', 'C. Mác và Ph. Ăng-ghen', 'R. Ô-oen'],
        answer: 2,
      },
      {
        stem: 'Tác phẩm nào đánh dấu sự ra đời của chủ nghĩa xã hội khoa học?',
        options: ['Bộ Tư bản', 'Tuyên ngôn của Đảng Cộng sản', 'Hệ tư tưởng Đức', 'Chống Đuy-rinh'],
        answer: 1,
      },
      {
        stem: 'Tuyên ngôn của Đảng Cộng sản được công bố vào năm nào?',
        options: ['Năm 1844', 'Năm 1867', 'Năm 1848', 'Năm 1917'],
        answer: 2,
      },
    ],
  },
  {
    title: 'Chương 2: Sứ mệnh lịch sử của giai cấp công nhân',
    questions: [
      {
        stem: 'Sứ mệnh lịch sử của giai cấp công nhân là gì?',
        options: [
          'Xoá bỏ chế độ tư bản chủ nghĩa, xây dựng xã hội xã hội chủ nghĩa và cộng sản chủ nghĩa',
          'Xây dựng chế độ phong kiến mới',
          'Bảo vệ lợi ích của giai cấp tư sản',
          'Duy trì chế độ tư hữu về tư liệu sản xuất',
        ],
        answer: 0,
      },
      {
        stem: 'Đặc điểm nổi bật của giai cấp công nhân là gắn với:',
        options: [
          'Nền sản xuất nông nghiệp lạc hậu',
          'Nền sản xuất thủ công cá thể',
          'Nền sản xuất công nghiệp hiện đại',
          'Hoạt động buôn bán nhỏ lẻ',
        ],
        answer: 2,
      },
      {
        stem: 'Đội tiên phong của giai cấp công nhân là:',
        options: ['Công đoàn', 'Đảng Cộng sản', 'Đoàn Thanh niên', 'Mặt trận dân tộc thống nhất'],
        answer: 1,
      },
      {
        stem: 'Đảng Cộng sản Việt Nam ra đời vào năm nào?',
        options: ['Năm 1925', 'Năm 1927', 'Năm 1930', 'Năm 1945'],
        answer: 2,
      },
    ],
  },
  {
    title: 'Chương 3: Chủ nghĩa xã hội và thời kỳ quá độ lên chủ nghĩa xã hội',
    questions: [
      {
        stem: 'Thời kỳ quá độ lên chủ nghĩa xã hội ở Việt Nam là quá độ:',
        options: [
          'Trực tiếp từ chủ nghĩa tư bản',
          'Bỏ qua chế độ tư bản chủ nghĩa',
          'Từ chế độ nô lệ',
          'Từ chủ nghĩa cộng sản nguyên thuỷ',
        ],
        answer: 1,
      },
      {
        stem: 'Nhà nước xã hội chủ nghĩa là nhà nước của:',
        options: [
          'Giai cấp tư sản',
          'Nhân dân, do nhân dân, vì nhân dân',
          'Một nhóm người có quyền lực',
          'Các tổ chức tôn giáo',
        ],
        answer: 1,
      },
      {
        stem: 'Nền kinh tế ở Việt Nam trong thời kỳ quá độ là:',
        options: [
          'Kinh tế tự cung tự cấp',
          'Kinh tế kế hoạch hoá tập trung',
          'Kinh tế thị trường định hướng xã hội chủ nghĩa',
          'Kinh tế tư bản chủ nghĩa thuần tuý',
        ],
        answer: 2,
      },
    ],
  },
];
