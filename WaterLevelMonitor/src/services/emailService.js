import { init, send } from '@emailjs/browser';

// ⚠️ REPLACE THESE WITH YOUR VALUES FROM EMAILJS DASHBOARD
// Get them from: https://dashboard.emailjs.com
const EMAILJS_SERVICE_ID =
  process.env.EXPO_PUBLIC_EMAILJS_SERVICE_ID ||
  process.env.EMAILJS_SERVICE_ID ||
  'YOUR_SERVICE_ID';
const EMAILJS_TEMPLATE_ID =
  process.env.EXPO_PUBLIC_EMAILJS_TEMPLATE_ID ||
  process.env.EMAILJS_TEMPLATE_ID ||
  'YOUR_TEMPLATE_ID';
const EMAILJS_PUBLIC_KEY =
  process.env.EXPO_PUBLIC_EMAILJS_PUBLIC_KEY ||
  process.env.EMAILJS_PUBLIC_KEY ||
  process.env.EMAILJS_PUBLIC_key ||
  'YOUR_PUBLIC_KEY';

class EmailService {
  constructor() {
    // Initialize EmailJS with your public key
    init(EMAILJS_PUBLIC_KEY);
    this.lastEmailSent = {
      low: 0,
      high: 0,
    };
    // Email cooldown: 5 minutes (same as push notifications)
    this.emailCooldown = 5 * 60 * 1000;
  }

  // Check if we should send email (cooldown logic)
  shouldSendEmail(alertType) {
    const now = Date.now();
    const lastEmail = this.lastEmailSent[alertType];
    
    if (now - lastEmail < this.emailCooldown) {
      console.log(`⏰ Email cooldown active for ${alertType}`);
      return false;
    }

    this.lastEmailSent[alertType] = now;
    return true;
  }

  // Send low water level alert email
  async sendLowWaterAlert(userEmail, userName, waterLevel, threshold, tankName) {
    if (!this.shouldSendEmail('low')) {
      return { success: false, message: 'Cooldown active' };
    }

    try {
      const templateParams = {
        to_email: userEmail,
        user_name: userName,
        alert_type: '🚨 CRITICAL LOW',
        tank_name: tankName,
        water_level: waterLevel,
        threshold: threshold,
        message: `Water level has dropped to ${waterLevel}% (Below ${threshold}%). Immediate refill needed!`,
        timestamp: new Date().toLocaleString(),
      };

      const response = await send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        templateParams
      );

      console.log('✅ Low water email sent:', response.status, response.text);
      return { success: true, response };
    } catch (error) {
      console.error('❌ Email send error:', error);
      return { success: false, error: error.message };
    }
  }

  // Send high water level alert email
  async sendHighWaterAlert(userEmail, userName, waterLevel, threshold, tankName) {
    if (!this.shouldSendEmail('high')) {
      return { success: false, message: 'Cooldown active' };
    }

    try {
      const templateParams = {
        to_email: userEmail,
        user_name: userName,
        alert_type: '⚠️ HIGH LEVEL',
        tank_name: tankName,
        water_level: waterLevel,
        threshold: threshold,
        message: `Water level has reached ${waterLevel}% (Above ${threshold}%). Stop filling to prevent overflow!`,
        timestamp: new Date().toLocaleString(),
      };

      const response = await send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        templateParams
      );

      console.log('✅ High water email sent:', response.status, response.text);
      return { success: true, response };
    } catch (error) {
      console.error('❌ Email send error:', error);
      return { success: false, error: error.message };
    }
  }

  // Send normal status email
  async sendNormalStatusEmail(userEmail, userName, waterLevel, tankName) {
    try {
      const templateParams = {
        to_email: userEmail,
        user_name: userName,
        alert_type: '✅ NORMAL',
        tank_name: tankName,
        water_level: waterLevel,
        threshold: 'N/A',
        message: `Water level is at ${waterLevel}%. All systems operating normally.`,
        timestamp: new Date().toLocaleString(),
      };

      const response = await send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        templateParams
      );

      console.log('✅ Normal status email sent:', response.status);
      return { success: true, response };
    } catch (error) {
      console.error('❌ Email send error:', error);
      return { success: false, error: error.message };
    }
  }

  // Test email function
  async sendTestEmail(userEmail, userName) {
    try {
      const templateParams = {
        to_email: userEmail,
        user_name: userName,
        alert_type: '🧪 TEST',
        tank_name: 'Test Tank',
        water_level: 50,
        threshold: 20,
        message: 'This is a test email from your Water Level Monitoring System. If you received this, email notifications are working correctly!',
        timestamp: new Date().toLocaleString(),
      };

      const response = await send(
        EMAILJS_SERVICE_ID,
        EMAILJS_TEMPLATE_ID,
        templateParams
      );

      console.log('✅ Test email sent:', response.status);
      return { success: true, response };
    } catch (error) {
      console.error('❌ Test email error:', error);
      return { success: false, error: error.message };
    }
  }

  // Check if EmailJS is configured
  isConfigured() {
    return (
      EMAILJS_SERVICE_ID !== 'YOUR_SERVICE_ID' &&
      EMAILJS_TEMPLATE_ID !== 'YOUR_TEMPLATE_ID' &&
      EMAILJS_PUBLIC_KEY !== 'YOUR_PUBLIC_KEY'
    );
  }
}

export default new EmailService();
