Feature: Campus resource reservation
  As a student
  I want to reserve campus rooms, labs, and equipment online
  So that I can plan my study time without booking conflicts

  Background:
    Given the reservation system contains only the sample resources
    And I am on the CampusHub home page as student "e2e-student"

  Scenario: Student successfully reserves an available study room
    When I filter resources by type "Study rooms"
    And I select "Study Room 302"
    And I submit a reservation for tomorrow from "10:00 AM" to "11:00 AM"
    Then I should see a booking confirmation for "10:00 AM" to "11:00 AM"
    And the reservation for "Study Room 302" should appear in "My bookings" as "Pending"

  Scenario: Student receives a conflict alert on double-booking
    Given "Robotics Lab" is already reserved tomorrow from "2:00 PM" to "3:00 PM" by another student
    When I select "Robotics Lab"
    And I submit a reservation for tomorrow from "2:00 PM" to "3:00 PM"
    Then I should see the conflict alert "This resource is already reserved for the selected time window"
    And my reservation request should not be created

  Scenario Outline: Overlap rules around an existing 2:00 PM to 3:00 PM booking
    Given "Robotics Lab" is already reserved tomorrow from "2:00 PM" to "3:00 PM" by another student
    When I select "Robotics Lab"
    And I submit a reservation for tomorrow from "<start>" to "<end>"
    Then the booking should be <outcome>

    Examples:
      | start   | end     | outcome  | reason                                   |
      | 2:30 PM | 3:30 PM | rejected | overlaps the second half                 |
      | 1:00 PM | 2:00 PM | accepted | ends exactly when the other one starts   |
      | 3:00 PM | 4:00 PM | accepted | starts exactly when the other one ends   |

  Scenario: Student cannot submit a booking that ends before it starts
    When I select "Study Room 302"
    And I submit a reservation for tomorrow from "11:00 AM" to "10:00 AM"
    Then I should see the validation message "End time must be after the start time."
    And no reservation request should be sent to the server

  Scenario: An unavailable resource cannot be booked
    When I filter resources by type "Labs"
    Then "Chemistry Lab 2" should be shown as "Not available"
    And I should not be able to select "Chemistry Lab 2"

  Scenario: Cancelling a booking frees the time slot
    Given I have reserved "Projector #3" for tomorrow from "9:00 AM" to "10:00 AM"
    When I cancel the reservation for "Projector #3" in "My bookings"
    Then "My bookings" should show that I have no active reservations
    And I can reserve "Projector #3" for tomorrow from "9:00 AM" to "10:00 AM" again

  Scenario: A misconfigured API address shows an error instead of a blank page
    Given the API address points at a server that answers with a web page instead of data
    When I reload the CampusHub home page
    Then I should see the error "The server sent an unexpected response"
    And the page should stay usable with its heading and filters visible
