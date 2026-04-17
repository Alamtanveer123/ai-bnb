import React, { useState } from "react";

const uiOptions = ["UPI (GPay, PhonePe, Paytm)", "Credit/Debit Card", "Net Banking"];

export default function PaymentPage({
  bookingDetails,
  selectedHotel,
  selectedRoom,
  totalPrice,
  onCancel,
  onComplete,
}) {
  const [paymentState, setPaymentState] = useState("idle"); // idle, processing, success, failed
  const [selectedMethod, setSelectedMethod] = useState(uiOptions[0]);
  const [errorMessage, setErrorMessage] = useState("");
  const [bookingId, setBookingId] = useState("");

  const handlePay = () => {
    setPaymentState("processing");
    setErrorMessage("");

    // Simulate 2.5s network delay
    setTimeout(() => {
      // Made it 90% success rate so it's easier to test the success scenario
      const isSuccess = Math.random() > 0.1; 
      if (isSuccess) {
        setPaymentState("success");
        // Notify parent to actually process the api
        onComplete({ paymentStatus: "paid", amount: totalPrice })
          .then((res) => {
            if (res && res.data && res.data._id) {
              setBookingId(res.data._id);
            } else {
              setBookingId("DEMO-" + Math.floor(Math.random() * 1000000));
            }
          })
          .catch(() => {
            // If actual API call fails, we revert to failed UI
            setPaymentState("failed");
            setErrorMessage("API Error: Backend could not process payment.");
          });
      } else {
        setPaymentState("failed");
        setErrorMessage("Payment declined by bank. Please try again.");
      }
    }, 2500);
  };

  const handleDownloadInvoice = () => {
    import("jspdf")
      .then(({ jsPDF }) => {
        const doc = new jsPDF();
        doc.setFont("helvetica", "bold");
        doc.setFontSize(22);
        doc.text("AI BNB - Booking Invoice", 20, 20);

        doc.setFontSize(14);
        doc.setFont("helvetica", "normal");
        doc.text(`Booking ID: ${bookingId}`, 20, 40);
        doc.text(`Hotel: ${selectedHotel.hotel.name}`, 20, 50);
        doc.text(`Room: ${selectedRoom.roomType}`, 20, 60);

        doc.text(`Check In: ${bookingDetails.checkIn}`, 20, 80);
        doc.text(`Check Out: ${bookingDetails.checkOut}`, 20, 90);
        doc.text(`Guests: ${bookingDetails.guests}`, 20, 100);

        doc.setFont("helvetica", "bold");
        doc.text(`Total Amount Paid: Rs. ${totalPrice}`, 20, 120);
        doc.text("Payment Status: SUCCESSFUL", 20, 130);
        doc.text(`Payment Method: ${selectedMethod}`, 20, 140);

        doc.setFont("helvetica", "italic");
        doc.setFontSize(10);
        doc.text("Note: This is a demo invoice.", 20, 160);

        doc.save(`Invoice_${bookingId}.pdf`);
      })
      .catch(() => {
        setErrorMessage("Invoice generation failed. Please try again.");
      });
  };

  if (paymentState === "success" && bookingId) {
    return (
      <div className="payment-overlay">
        <div className="payment-card success-view">
          <div className="icon-success">✅</div>
          <h2>Payment Successful!</h2>
          <p>Your sanctuary awaits. Your booking has been confirmed.</p>
          <div className="summary-box">
            <p><strong>Booking ID:</strong> {bookingId}</p>
            <p><strong>Hotel:</strong> {selectedHotel.hotel.name}</p>
            <p><strong>Dates:</strong> {bookingDetails.checkIn} to {bookingDetails.checkOut}</p>
            <p><strong>Total Paid:</strong> Rs. {totalPrice}</p>
          </div>
          <div className="payment-actions">
            <button onClick={handleDownloadInvoice} className="primary-cta">
              Download Invoice (PDF)
            </button>
            <button onClick={onCancel} className="secondary-cta">
              Return to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="payment-overlay">
      <div className="payment-card">
        <header className="payment-header">
          <h2>Complete Your Payment</h2>
          <button onClick={onCancel} className="icon-button close-btn" disabled={paymentState === "processing"}>✕</button>
        </header>

        <div className="demo-banner">
          ⚠️ This is a demo payment system. No real money transaction will occur.
        </div>

        <div className="payment-body">
          <div className="payment-summary">
            <h3>Booking Summary</h3>
            <p><strong>Hotel:</strong> {selectedHotel.hotel.name}</p>
            <p><strong>Room:</strong> {selectedRoom.roomType}</p>
            <p><strong>Dates:</strong> {bookingDetails.checkIn} to {bookingDetails.checkOut}</p>
            <p><strong>Guests:</strong> {bookingDetails.guests}</p>
            <hr />
            <div className="total-amount">
               <strong>Total Amount:</strong> <span>Rs. {totalPrice}</span>
            </div>
          </div>

          <div className="payment-methods">
            <h3>Select Payment Method</h3>
            {uiOptions.map((method) => (
              <label key={method} className={`method-option ${selectedMethod === method ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="paymentMethod"
                  value={method}
                  checked={selectedMethod === method}
                  onChange={(e) => setSelectedMethod(e.target.value)}
                  disabled={paymentState === "processing"}
                />
                {method}
              </label>
            ))}
          </div>
        </div>

        {paymentState === "failed" && (
          <div className="error-banner">
            ❌ {errorMessage}
          </div>
        )}

        <div className="payment-footer">
          {paymentState === "processing" ? (
            <button disabled className="primary-cta processing-btn">
              <span className="spinner"></span> Processing...
            </button>
          ) : (
            <button onClick={handlePay} className="primary-cta">
              {paymentState === "failed" ? "Retry Payment" : `Pay Rs. ${totalPrice} Now`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
