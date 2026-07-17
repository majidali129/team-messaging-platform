import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class MailsService {
  private resend: Resend;
  constructor(private readonly configService: ConfigService) {
    this.resend = new Resend(this.configService.get<string>('RESEND_API_KEY'));
  }
  async sendInvitationMail(
    email: string,
    inviterName: string,
    workspaceName: string,
    token: string,
    inviteId: string,
  ) {
    const baseUrl = this.configService.get('CLIENT_URL') as string;
    const inviteUrl = `${baseUrl}/invites/accept?token=${encodeURIComponent(token)}&inviteId=${inviteId}`;

    const htmlContent = this.getInvitationTemplate(
      inviterName,
      workspaceName,
      inviteUrl,
    );
    return await this.resend.emails.send({
      from: ' Buzz <no-reply@majidali.dev>',
      to: email,
      subject: `${inviterName} invited you to join ${workspaceName} on Buzz`,
      html: htmlContent,
    });
  }

  private getInvitationTemplate(
    inviterName: string,
    workspaceName: string,
    inviteUrl: string,
  ): string {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>You're Invited</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f5f7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f4f5f7; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table width="100%" max-width="500px" border="0" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05); overflow: hidden; max-width: 500px;">
          <tr>
            <td align="center" style="padding: 32px 40px 20px 40px;">
              <div style="font-size: 24px; font-weight: 700; color: #4F46E5; letter-spacing: -0.5px;">Buzz</div>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 40px 40px 40px; text-align: left;">
              <h1 style="font-size: 20px; font-weight: 600; color: #1F2937; margin: 0 0 16px 0; line-height: 1.4;">
                Join your team on Buzz
              </h1>
              <p style="font-size: 15px; color: #4B5563; margin: 0 0 24px 0; line-height: 1.6;">
                Hello,
              </p>
              <p style="font-size: 15px; color: #4B5563; margin: 0 0 24px 0; line-height: 1.6;">
            <strong>${inviterName}</strong> has invited you to join the <strong>${workspaceName}</strong> workspace on Buzz. Buzz helps teams communicate through channels, messages, alerts, and real-time updates.
              </p>
              <table border="0" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                <tr>
                  <td align="center" style="border-radius: 8px; background-color: #4F46E5;">
                    <a href="${inviteUrl}" target="_blank" style="display: inline-block; padding: 14px 32px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 8px;">
                      Accept Invitation
                    </a>
                  </td>
                </tr>
              </table>
              <p style="font-size: 13px; color: #9CA3AF; margin: 24px 0 0 0; line-height: 1.5;">
                If you did not expect this invitation, you can safely ignore this email. This link will expire in 24 hours.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB;">
              <p style="font-size: 12px; color: #9CA3AF; margin: 0;">
                © 2026 Buzz. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }
}
