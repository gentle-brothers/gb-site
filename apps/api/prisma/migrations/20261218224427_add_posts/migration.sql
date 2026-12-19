-- CreateEnum
CREATE TYPE "PostKind" AS ENUM ('NOTICE', 'NEWS');

-- CreateTable
CREATE TABLE "post" (
    "id" UUID NOT NULL,
    "kind" "PostKind" NOT NULL,
    "title" TEXT,
    "body" TEXT NOT NULL,
    "target_scope" "EventTargetScope" NOT NULL DEFAULT 'ALL',
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMPTZ(3),

    CONSTRAINT "post_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_target_part" (
    "post_id" UUID NOT NULL,
    "part_id" UUID NOT NULL,

    CONSTRAINT "post_target_part_pkey" PRIMARY KEY ("post_id","part_id")
);

-- CreateTable
CREATE TABLE "post_read" (
    "post_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "read_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_read_pkey" PRIMARY KEY ("post_id","member_id")
);

-- CreateIndex
CREATE INDEX "post_kind_id_idx" ON "post"("kind", "id" DESC);

-- CreateIndex
CREATE INDEX "post_target_part_part_id_idx" ON "post_target_part"("part_id");

-- CreateIndex
CREATE INDEX "post_read_member_id_idx" ON "post_read"("member_id");

-- AddForeignKey
ALTER TABLE "post" ADD CONSTRAINT "post_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_target_part" ADD CONSTRAINT "post_target_part_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_target_part" ADD CONSTRAINT "post_target_part_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_read" ADD CONSTRAINT "post_read_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_read" ADD CONSTRAINT "post_read_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
