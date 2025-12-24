import requests
import sys
import json
import time
from datetime import datetime
import os

class VideoVaultAPITester:
    def __init__(self, base_url="https://videovault-409.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.user_id = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name} - PASSED")
        else:
            print(f"❌ {name} - FAILED: {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details,
            "timestamp": datetime.now().isoformat()
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)

        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers, timeout=30)

            success = response.status_code == expected_status
            details = f"Status: {response.status_code}"
            
            if not success:
                details += f", Expected: {expected_status}"
                try:
                    error_data = response.json()
                    details += f", Response: {error_data}"
                except:
                    details += f", Response: {response.text[:200]}"

            self.log_test(name, success, details)
            
            if success:
                try:
                    return True, response.json()
                except:
                    return True, {}
            else:
                return False, {}

        except Exception as e:
            self.log_test(name, False, f"Exception: {str(e)}")
            return False, {}

    def test_user_registration(self):
        """Test user registration"""
        test_email = f"test_user_{int(time.time())}@example.com"
        test_password = "TestPass123!"
        
        success, response = self.run_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data={"email": test_email, "password": test_password}
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.user_id = response['user']['id']
            self.test_email = test_email
            self.test_password = test_password
            return True
        return False

    def test_user_login(self):
        """Test user login"""
        success, response = self.run_test(
            "User Login",
            "POST",
            "auth/login",
            200,
            data={"email": self.test_email, "password": self.test_password}
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            return True
        return False

    def test_get_current_user(self):
        """Test get current user"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        return success

    def test_list_videos_empty(self):
        """Test listing videos when empty"""
        success, response = self.run_test(
            "List Videos (Empty)",
            "GET",
            "videos",
            200
        )
        return success

    def test_video_upload(self):
        """Test video upload (simulated)"""
        # Create a small test file
        test_content = b"fake video content for testing"
        
        try:
            # Use multipart form data for file upload
            files = {'file': ('test_video.mp4', test_content, 'video/mp4')}
            headers = {'Authorization': f'Bearer {self.token}'}
            
            response = requests.post(
                f"{self.api_url}/videos/upload?title=Test Video",
                files=files,
                headers=headers,
                timeout=30
            )
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                try:
                    data = response.json()
                    self.video_id = data.get('id')
                    details += f", Video ID: {self.video_id}"
                except:
                    success = False
                    details += ", No JSON response"
            else:
                try:
                    error_data = response.json()
                    details += f", Response: {error_data}"
                except:
                    details += f", Response: {response.text[:200]}"
            
            self.log_test("Video Upload", success, details)
            return success
            
        except Exception as e:
            self.log_test("Video Upload", False, f"Exception: {str(e)}")
            return False

    def test_get_video(self):
        """Test getting a specific video"""
        if not hasattr(self, 'video_id') or not self.video_id:
            self.log_test("Get Video", False, "No video ID available")
            return False
            
        success, response = self.run_test(
            "Get Video",
            "GET",
            f"videos/{self.video_id}",
            200
        )
        return success

    def test_list_videos_with_content(self):
        """Test listing videos with content"""
        success, response = self.run_test(
            "List Videos (With Content)",
            "GET",
            "videos",
            200
        )
        return success

    def test_video_filtering(self):
        """Test video filtering by status"""
        success, response = self.run_test(
            "Filter Videos by Status",
            "GET",
            "videos?status=processing",
            200
        )
        return success

    def test_admin_endpoints_as_editor(self):
        """Test admin endpoints as editor (should fail)"""
        success, response = self.run_test(
            "Admin Access as Editor (Should Fail)",
            "GET",
            "admin/users",
            403  # Should be forbidden
        )
        return success

    def test_video_deletion(self):
        """Test video deletion"""
        if not hasattr(self, 'video_id') or not self.video_id:
            self.log_test("Delete Video", False, "No video ID available")
            return False
            
        success, response = self.run_test(
            "Delete Video",
            "DELETE",
            f"videos/{self.video_id}",
            200
        )
        return success

    def test_invalid_endpoints(self):
        """Test invalid endpoints"""
        success, response = self.run_test(
            "Invalid Endpoint (Should 404)",
            "GET",
            "nonexistent/endpoint",
            404
        )
        return success

    def test_unauthorized_access(self):
        """Test unauthorized access"""
        # Temporarily remove token
        original_token = self.token
        self.token = None
        
        success, response = self.run_test(
            "Unauthorized Access (Should 401)",
            "GET",
            "videos",
            401
        )
        
        # Restore token
        self.token = original_token
        return success

    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting VideoVault API Tests...")
        print(f"📍 Testing against: {self.base_url}")
        print("=" * 60)

        # Authentication tests
        if not self.test_user_registration():
            print("❌ Registration failed, stopping tests")
            return False

        if not self.test_user_login():
            print("❌ Login failed, stopping tests")
            return False

        self.test_get_current_user()

        # Video management tests
        self.test_list_videos_empty()
        self.test_video_upload()
        
        # Wait a bit for processing to start
        time.sleep(2)
        
        self.test_get_video()
        self.test_list_videos_with_content()
        self.test_video_filtering()

        # Permission tests
        self.test_admin_endpoints_as_editor()
        self.test_unauthorized_access()
        self.test_invalid_endpoints()

        # Cleanup
        self.test_video_deletion()

        # Print results
        print("=" * 60)
        print(f"📊 Tests completed: {self.tests_passed}/{self.tests_run} passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print(f"⚠️  {self.tests_run - self.tests_passed} tests failed")
            return False

def main():
    tester = VideoVaultAPITester()
    success = tester.run_all_tests()
    
    # Save detailed results
    results = {
        "summary": {
            "total_tests": tester.tests_run,
            "passed_tests": tester.tests_passed,
            "failed_tests": tester.tests_run - tester.tests_passed,
            "success_rate": (tester.tests_passed / tester.tests_run * 100) if tester.tests_run > 0 else 0,
            "timestamp": datetime.now().isoformat()
        },
        "test_results": tester.test_results
    }
    
    with open('/app/backend_test_results.json', 'w') as f:
        json.dump(results, f, indent=2)
    
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())