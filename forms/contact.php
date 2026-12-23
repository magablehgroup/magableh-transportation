<?php
/**
 * Booking form handler for Magableh Transportation
 * Requires BootstrapMade PHP Email Form library:
 * assets/vendor/php-email-form/php-email-form.php
 */

$receiving_email_address = 'bookings@magablehgroup.com';

if (file_exists($php_email_form = '../assets/vendor/php-email-form/php-email-form.php')) {
  include($php_email_form);
} else {
  die('Unable to load the "PHP Email Form" Library!');
}

function post_value($key) {
  return isset($_POST[$key]) ? trim($_POST[$key]) : '';
}

$name = post_value('name');
$email = post_value('email');
$phone = post_value('phone');
$pickup_location = post_value('pickup_location');
$dropoff_location = post_value('dropoff_location');
$pickup_date = post_value('pickup_date');
$pickup_time = post_value('pickup_time');
$passengers = post_value('passengers');
$service_type = post_value('service_type');
$special_requests = post_value('special_requests');

if (
  empty($name) ||
  empty($email) ||
  empty($phone) ||
  empty($pickup_location) ||
  empty($dropoff_location) ||
  empty($pickup_date) ||
  empty($pickup_time) ||
  empty($passengers) ||
  empty($service_type)
) {
  die('Please complete all required booking fields.');
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
  die('Invalid email address.');
}

$contact = new PHP_Email_Form;
$contact->ajax = true;

$contact->to = $receiving_email_address;
$contact->from_name = $name;
$contact->from_email = $email;
$contact->subject = 'New Ride Request from ' . $name;

$contact->add_message($name, 'Full Name');
$contact->add_message($email, 'Email');
$contact->add_message($phone, 'Phone');
$contact->add_message($service_type, 'Service Type');
$contact->add_message($pickup_location, 'Pickup Location');
$contact->add_message($dropoff_location, 'Drop-off Location');
$contact->add_message($pickup_date, 'Pickup Date');
$contact->add_message($pickup_time, 'Pickup Time');
$contact->add_message($passengers, 'Number of Passengers');

if (!empty($special_requests)) {
  $contact->add_message($special_requests, 'Special Requests', 10);
}

echo $contact->send();
?>