import Legal from '@/components/Legal';
export const metadata = { title: 'Privacy Policy · Boafoɔ' };
export default function Privacy() {
  return (
    <Legal title="Privacy Policy">
      <p>[YOUR COMPANY NAME] (“we”) respects your privacy and handles personal data in line with Ghana’s Data Protection Act, 2012 (Act 843).</p>
      <h3>What we collect</h3>
      <p>Name, email, phone number, area or address, your location when you choose to share it, bookings, price offers, chat messages, and (for handymen) profile details, services, fees, work portfolio photos and payout destination details (such as a Mobile Money number or bank account number).</p>
      <h3>Why we use it</h3>
      <p>To create your account, match customers with handymen within 5km, run bookings, chat and price offers, verify phone numbers, send SMS alerts and codes, keep the platform safe, and resolve disputes.</p>
      <h3>Identity verification (handymen)</h3>
      <p>To keep customers safe, handymen must verify their identity. We collect your Ghana Card number, your name as on the card, photos of the front and back of the card, and two live selfies. These are used only to confirm you are who you say you are and to prevent fraud. They are stored in private storage, are visible only to authorised Boafoɔ staff, and are never shown to customers. Customers only see an “ID verified” badge. We keep this information for [RETENTION PERIOD] and delete the photos afterwards or on request, unless the law requires otherwise.</p>
      <h3>Who sees it</h3>
      <p>Once a customer and handyman share a booking, each can see the other’s name. Phone numbers are not shown to other users: Boafoɔ staff can see both parties’ contact details and share what is needed to arrange the job. Handymen’s name, area, bio, profile photo, work portfolio photos, services and fees are visible to customers searching nearby. Provider payout destination details are private and are visible only to the provider and authorised administrators; they are not shown to customers. Customers’ exact location is shared only with the handyman they book. We do not sell your data.</p>
      <h3>Service providers we use</h3>
      <p>Supabase (database and login), Vercel (hosting), and [SMS PROVIDER] (text messages). They process data for us under their own security commitments.</p>
      <h3>Keeping and deleting data</h3>
      <p>We keep your data while your account is active and as needed for legal or safety reasons. You can ask us to correct or delete your data at [CONTACT EMAIL].</p>
      <h3>Your rights</h3>
      <p>You may ask to access, correct or delete your personal data, or object to certain uses, by contacting us. You may also complain to Ghana’s Data Protection Commission.</p>
      <h3>Children</h3>
      <p>Boafoɔ is for people 18 and over.</p>
      <h3>Contact</h3>
      <p>[CONTACT EMAIL] · [PHONE] · [ADDRESS]</p>
    </Legal>
  );
}
