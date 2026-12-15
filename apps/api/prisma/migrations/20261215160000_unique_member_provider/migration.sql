-- CreateIndex
CREATE UNIQUE INDEX "auth_account_member_id_provider_key" ON "auth_account"("member_id", "provider");
