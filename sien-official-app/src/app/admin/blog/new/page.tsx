import { BlogEditor } from "@/components/admin/blog/BlogEditor";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { emptyBlock } from "@/lib/blog-blocks";
import { saveBlogArticle } from "../actions";

export default async function NewPostPage() {
  await requireAdminPage();
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">新しいブログ記事</h1>
      <BlogEditor
        action={saveBlogArticle.bind(null, null, 0)}
        published={false}
        initial={{ format: 1, title: "", category: "", imageUrl: null, blocks: [emptyBlock("paragraph", "first-paragraph")] }}
      />
    </div>
  );
}
