export const SITE_ADMIN_GROUPS = [
  {
    label: "更新情報",
    links: [
      { href: "/admin/blog", label: "ブログ" },
      { href: "/admin/news", label: "お知らせ" },
    ],
  },
  {
    label: "実績・レビュー",
    links: [
      { href: "/admin/portfolio", label: "実績" },
      { href: "/admin/reviews", label: "お客様の声" },
    ],
  },
  {
    label: "サービス・料金",
    links: [
      { href: "/admin/services", label: "サービス内容" },
      { href: "/admin/plans", label: "料金プラン" },
      { href: "/admin/campaigns", label: "キャンペーン" },
    ],
  },
  {
    label: "サイト情報",
    links: [
      { href: "/admin/profile", label: "プロフィール・サイト情報" },
      { href: "/admin/faq", label: "よくある質問" },
    ],
  },
] as const;
