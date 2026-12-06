CREATE TABLE IF NOT EXISTS "BlogEditorState" (
    "postId" TEXT NOT NULL,
    "draft" JSONB,
    "publishedBlocks" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BlogEditorState_pkey" PRIMARY KEY ("postId"),
    CONSTRAINT "BlogEditorState_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "BlogImage" (
    "id" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BlogImage_pkey" PRIMARY KEY ("id")
);
