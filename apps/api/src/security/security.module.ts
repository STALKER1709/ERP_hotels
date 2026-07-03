import { Global, Module } from "@nestjs/common";
import { PasswordService } from "./password.service";
import { HmacService } from "./hmac.service";

@Global()
@Module({
  providers: [PasswordService, HmacService],
  exports: [PasswordService, HmacService],
})
export class SecurityModule {}
