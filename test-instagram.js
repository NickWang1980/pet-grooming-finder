// Test Instagram scraper
const { instagramScraper } = require('./packages/api/dist/scraper/instagram-scraper.js');

async function testInstagram() {
  try {
    console.log('🧪 Testing Instagram scraper...');
    
    const posts = await instagramScraper.scrapeInstagramPosts({
      businessName: 'Pet Paradise Grooming'
    });
    
    console.log(`Found ${posts.length} Instagram posts:`);
    posts.forEach((post, index) => {
      console.log(`${index + 1}. ${post.caption.substring(0, 50)}... (${post.likes} likes)`);
    });
    
  } catch (error) {
    console.error('Instagram scraper test failed:', error.message);
  }
}

testInstagram();