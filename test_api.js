async function testAPI() {
  try {
    const response = await fetch('http://localhost:5000/run', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        code: `#include <iostream>
using namespace std;

int main(){
 cout<<"Hello World";
 return 0;
}`,
        language: 'cpp'
      })
    });

    const data = await response.json();
    console.log('Response:', data);
  } catch (error) {
    console.error('Error:', error);
  }
}

testAPI();